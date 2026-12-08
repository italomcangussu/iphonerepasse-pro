// Characterization tests for the UAZAPI webhook handler.
//
// They pin what `handler` does TODAY — responses, rows written, events logged,
// HTTP calls made — running it end-to-end against an in-memory Supabase
// (`_shared/testing/fake_supabase.ts`). They are the safety net for
// refactoring the handler; a behavior that looks wrong is pinned as-is and
// marked "CURRENT BEHAVIOR", to be changed only in its own behavior commit.

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  FAKE_SUPABASE_URL,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { handler } from "./index.ts";

type Json = Record<string, unknown>;

const CUSTOMER_JID = "5585999990000@s.whatsapp.net";
const N8N_WEBHOOK = "https://n8n.example.test/webhook/bia";

const channelRow = (overrides: Json = {}): Json => ({
  id: "ch-1",
  store_id: "store-1",
  provider: "uazapi",
  is_active: true,
  webhook_secret: "s3cret",
  uaz_instance_name: "loja-centro",
  uaz_instance_token: "inst-token",
  uaz_subdomain: "loja",
  api_key: null,
  is_admin_console: false,
  ai_entry_mode: null,
  ai_resume_webhook_url: null,
  ...overrides,
});

const inboundPayload = (message: Json = {}, extra: Json = {}): Json => ({
  EventType: "messages",
  instanceName: "loja-centro",
  message: {
    messageid: "MSG-1",
    chatid: CUSTOMER_JID,
    sender: CUSTOMER_JID,
    fromMe: false,
    text: "Oi, tem iPhone 13?",
    senderName: "Maria",
    messageTimestamp: 1765200000000,
    messageType: "Conversation",
    ...message,
  },
  chat: { wa_chatid: CUSTOMER_JID, wa_name: "Maria" },
  ...extra,
});

const baseOptions = (overrides: Partial<FakeSupabaseOptions> = {}): FakeSupabaseOptions => ({
  tables: { crm_channels: [channelRow()] },
  uniques: { crm_messages: [["channel_id", "provider_message_id"]] },
  rpc: { upsert_crm_lead: () => "lead-1" },
  ...overrides,
});

const post = (
  body: unknown,
  { query = "channel_id=ch-1", secret = "s3cret" }: { query?: string; secret?: string | null } = {},
): Request =>
  new Request(`https://edge.local/crm-uaz-webhook-receiver?${query}`, {
    method: "POST",
    headers: secret ? { "x-webhook-secret": secret } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const send = async (request: Request): Promise<{ status: number; body: Json }> => {
  const response = await handler(request);
  const text = await response.text();
  return { status: response.status, body: text.startsWith("{") ? JSON.parse(text) : { text } };
};

// ─── Request gate ─────────────────────────────────────────────────────────────

Deno.test("OPTIONS answers the CORS preflight with 200 ok", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    const { status, body } = await send(new Request("https://edge.local/x", { method: "OPTIONS" }));
    assertEquals(status, 200);
    assertEquals(body, { text: "ok" });
  });
});

Deno.test("non-POST methods are rejected with 405", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    const { status } = await send(new Request("https://edge.local/x", { method: "GET" }));
    assertEquals(status, 405);
  });
});

Deno.test("an unparseable body is rejected with 400", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    const { status, body } = await send(post("{not json"));
    assertEquals(status, 400);
    assertEquals(body.error, "Invalid JSON body.");
  });
});

Deno.test("a legacy provider in the payload is rejected with 422 before any lookup", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status } = await send(post(inboundPayload({}, { provider: "zapi" })));
    assertEquals(status, 422);
    assertEquals(fake.calls.length, 0);
  });
});

// ─── Channel resolution and authentication ────────────────────────────────────

Deno.test("an unknown channel answers 404 and writes nothing", async () => {
  await withFakeSupabase(baseOptions({ tables: { crm_channels: [] } }), async (fake) => {
    const { status } = await send(post(inboundPayload()));
    assertEquals(status, 404);
    assertEquals(fake.rows("crm_messages").length, 0);
  });
});

Deno.test("without channel_id the channel is found by the payload instanceName", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status } = await send(post(inboundPayload(), { query: "" }));
    assertEquals(status, 200);
    const lookup = fake.callsTo("crm_channels", "GET")[0];
    assertObjectMatch(lookup.filters, {
      provider: "eq.uazapi",
      uaz_instance_name: "eq.loja-centro",
      is_active: "eq.true",
    });
  });
});

Deno.test("without channel_id or instance the channel is found by instance token, then api_key, then store_id", async () => {
  const anonymous = (extra: Json) => {
    const payload = inboundPayload({}, extra);
    delete payload.instanceName;
    return payload;
  };
  const lookups = (fake: { callsTo: (t: string, m?: string) => { filters: Record<string, string> }[] }) =>
    fake.callsTo("crm_channels", "GET").map((call) => call.filters);

  const byApiKey = baseOptions({
    tables: { crm_channels: [channelRow({ uaz_instance_token: null, api_key: "legacy-key", webhook_secret: null })] },
  });
  await withFakeSupabase(byApiKey, async (fake) => {
    const { status } = await send(post(anonymous({ token: "legacy-key" }), { query: "", secret: null }));
    assertEquals(status, 200);
    assertEquals(lookups(fake).slice(0, 2), [
      { provider: "eq.uazapi", uaz_instance_token: "eq.legacy-key", is_active: "eq.true" },
      { provider: "eq.uazapi", api_key: "eq.legacy-key", is_active: "eq.true" },
    ]);
  });

  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status } = await send(post(anonymous({ store_id: "store-1" }), { query: "" }));
    assertEquals(status, 200);
    assertEquals(lookups(fake)[0], { store_id: "eq.store-1", provider: "eq.uazapi", is_active: "eq.true" });
  });
});

Deno.test("an inactive channel picked by channel_id answers 409", async () => {
  const options = baseOptions({ tables: { crm_channels: [channelRow({ is_active: false })] } });
  await withFakeSupabase(options, async (fake) => {
    const { status } = await send(post(inboundPayload()));
    assertEquals(status, 409);
    assertEquals(fake.rows("crm_messages").length, 0);
  });
});

Deno.test("a wrong webhook secret answers 401 and writes nothing", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status } = await send(post(inboundPayload(), { secret: "wrong" }));
    assertEquals(status, 401);
    assertEquals(fake.rows("crm_messages").length, 0);
  });
});

Deno.test("the instance token in the payload authenticates without the secret header", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    const { status } = await send(post(inboundPayload({}, { token: "inst-token" }), { secret: null }));
    assertEquals(status, 200);
  });
});

// ─── Connection and message-update events ─────────────────────────────────────

Deno.test("a connection event stores the status on the channel and logs it", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send(post({ EventType: "connection", instanceName: "loja-centro", status: "connected" }));
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, handled: "connection" });
    const channel = fake.rows("crm_channels")[0];
    assertEquals(channel.uaz_connection_status, body.status);
    assert(typeof channel.uaz_last_status_at === "string");
    assertEquals(fake.eventTypes(), ["crm_uaz_connection_event"]);
  });
});

const storedOutbound = (overrides: Json = {}): Json => ({
  id: "msg-row-1",
  store_id: "store-1",
  conversation_id: "conv-1",
  channel_id: "ch-1",
  provider_message_id: "OUT-1",
  status: "sent",
  delivered_at: null,
  read_at: null,
  content: "Temos sim!",
  ...overrides,
});

const updateOptions = (message: Json = storedOutbound()) =>
  baseOptions({ tables: { crm_channels: [channelRow()], crm_messages: [message] } });

Deno.test("a read receipt marks the stored message read and fills both timestamps", async () => {
  await withFakeSupabase(updateOptions(), async (fake) => {
    const { status, body } = await send(post({ EventType: "messages_update", data: { id: "OUT-1", status: "read" } }));
    assertEquals(status, 200);
    assertObjectMatch(body, { handled: "messages_update", operation: "status", status: "read" });
    const row = fake.rows("crm_messages")[0];
    assertEquals(row.status, "read");
    assert(typeof row.delivered_at === "string");
    assert(typeof row.read_at === "string");
    assertEquals(fake.eventTypes(), ["crm_uaz_message_update"]);
  });
});

Deno.test("a delete-for-everyone update blanks the content and the media", async () => {
  await withFakeSupabase(updateOptions(storedOutbound({ media_url: "https://x/y.jpg", media_type: "image" })), async (fake) => {
    const { body } = await send(post({ EventType: "messages_update", data: { id: "OUT-1", type: "revoke" } }));
    assertEquals(body.operation, "deleted");
    assertObjectMatch(fake.rows("crm_messages")[0], {
      content: "[Mensagem apagada para todos]",
      media_url: null,
      media_type: null,
    });
  });
});

Deno.test("an edit update replaces the stored content with the edited text", async () => {
  await withFakeSupabase(updateOptions(), async (fake) => {
    const { body } = await send(post({
      EventType: "messages_update",
      data: { id: "OUT-1", editedMessage: { conversation: "Temos sim, 128GB!" } },
    }));
    assertEquals(body.operation, "edited");
    assertEquals(fake.rows("crm_messages")[0].content, "Temos sim, 128GB!");
  });
});

Deno.test("an update for an unknown message is ignored with 202", async () => {
  await withFakeSupabase(updateOptions(), async (fake) => {
    const { status, body } = await send(post({ EventType: "messages_update", data: { id: "NOPE", status: "read" } }));
    assertEquals(status, 202);
    assertObjectMatch(body, { ignored: true, reason: "message_not_found" });
    assertEquals(fake.rows("crm_messages")[0].status, "sent");
  });
});

// ─── Messages that are ignored ────────────────────────────────────────────────

Deno.test("an echo of a message sent by our own API is ignored", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send(post(inboundPayload({ wasSentByApi: true })));
    assertEquals(status, 202);
    assertEquals(body.reason, "echo_from_api");
    assertEquals(fake.callsTo("rpc:upsert_crm_lead").length, 0);
  });
});

Deno.test("group chats are dropped before any lead, message or AI dispatch", async () => {
  const groupJid = "120363000000000000@g.us";
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send(post(inboundPayload(
      { chatid: groupJid, isGroup: true },
      { chat: { wa_chatid: groupJid, wa_name: "Família" } },
    )));
    assertEquals(status, 202);
    assertEquals(body.reason, "group_message_ignored");
    assertEquals(fake.callsTo("rpc:upsert_crm_lead").length, 0);
    assertEquals(fake.rows("crm_messages").length, 0);
    assertEquals(fake.eventTypes(), ["crm_uaz_group_ignored"]);
  });
});

// ─── Customer inbound ─────────────────────────────────────────────────────────

Deno.test("a first customer message creates lead, conversation and message, then notifies", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send(post(inboundPayload()));
    assertEquals(status, 200);
    assertEquals(body, {
      success: true,
      deduped: false,
      messageId: fake.rows("crm_messages")[0].id,
      conversationId: "crm_conversations-1",
      leadId: "lead-1",
      direction: "inbound",
    });

    assertObjectMatch(fake.callsTo("rpc:upsert_crm_lead")[0].body as Json, {
      p_store_id: "store-1",
      p_phone: "+5585999990000",
      p_name: "Maria",
      p_contact_id: CUSTOMER_JID,
      p_channel_id: "ch-1",
      p_first_message: "Oi, tem iPhone 13?",
    });

    const conversationInsert = fake.callsTo("crm_conversations", "POST")[0].body as Json;
    assertObjectMatch(conversationInsert, { status: "open", ai_enabled: true, talk_id: CUSTOMER_JID, is_group: false });
    // A 1:1 chat has no group: group_name and group_avatar_url stay null (the
    // contact name comes from the lead).
    assertEquals(conversationInsert.group_name, null);
    assertEquals(conversationInsert.group_avatar_url, null);

    const message = fake.rows("crm_messages")[0];
    assertObjectMatch(message, {
      direction: "inbound",
      sender_type: "customer",
      content: "Oi, tem iPhone 13?",
      provider_message_id: "MSG-1",
      external_id: "MSG-1",
      media_url: null,
      status: "sent",
      sent_at: new Date(1765200000000).toISOString(),
      event_origin: "direct",
    });
    // Plain text has no media: media_type stays null, like crm-send-message.
    assertEquals(message.media_type, null);

    assertEquals(fake.callsTo("rpc:crm_apply_channel_to_conversation").length, 1);
    assertEquals(fake.callsTo("rpc:enqueue_crm_uaz_avatar_job").length, 1);

    const pushes = fake.externalCalls(`${FAKE_SUPABASE_URL}/functions/v1/push-send`)
      .map((call) => (call.body as Json).topic);
    assertEquals(pushes, ["crm_inbox", "new_lead"]);
  });
});

Deno.test("with no valid AI webhook the inbound is routed to a human and not dispatched", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    await send(post(inboundPayload()));
    assertObjectMatch(fake.rows("crm_conversations")[0], { status: "human_handling", ai_enabled: false });
    assertObjectMatch(fake.callsTo("crm_leads", "PATCH")[0].body as Json, {
      conversation_status: "em_atendimento_humano",
      attendance_owner: "humano_loja",
    });
    assertEquals(fake.eventTypes(), ["crm_uaz_inbound_message", "crm_ai_routing_decision"]);
    assertEquals(fake.externalCalls("n8n.example.test").length, 0);
  });
});

Deno.test("with a valid AI webhook the inbound goes to the AI and is dispatched to n8n", async () => {
  const options = baseOptions({
    tables: { crm_channels: [channelRow({ ai_entry_mode: "force_ai", ai_resume_webhook_url: N8N_WEBHOOK })] },
  });
  await withFakeSupabase(options, async (fake) => {
    await send(post(inboundPayload()));
    assertObjectMatch(fake.rows("crm_conversations")[0], { status: "ai_handling", ai_enabled: true });
    const dispatches = fake.externalCalls(N8N_WEBHOOK);
    assertEquals(dispatches.length, 1);
    assertEquals(dispatches[0].method, "POST");
  });
});

Deno.test("an existing conversation for the chat is reused and only one new-message push goes out", async () => {
  const options = baseOptions({
    tables: {
      crm_channels: [channelRow()],
      crm_conversations: [{ id: "conv-1", store_id: "store-1", lead_id: "lead-1", channel_id: "ch-1", talk_id: CUSTOMER_JID }],
    },
  });
  await withFakeSupabase(options, async (fake) => {
    const { body } = await send(post(inboundPayload()));
    assertEquals(body.conversationId, "conv-1");
    assertEquals(fake.callsTo("crm_conversations", "POST").length, 0);
    const pushes = fake.externalCalls("/functions/v1/push-send").map((call) => (call.body as Json).topic);
    assertEquals(pushes, ["crm_inbox"]);
  });
});

Deno.test("a redelivered message is deduped by provider id and keeps a single row", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const first = await send(post(inboundPayload()));
    const second = await send(post(inboundPayload()));
    assertEquals(second.status, 200);
    assertObjectMatch(second.body, { success: true, deduped: true, messageId: first.body.messageId });
    assertEquals(fake.rows("crm_messages").length, 1);
    assert(fake.eventTypes().includes("crm_uaz_deduped"));
  });
});

Deno.test("a click-to-WhatsApp ad stamps the paid-traffic source on the lead", async () => {
  const options = baseOptions({
    tables: { crm_channels: [channelRow()], crm_leads: [{ id: "lead-1", store_id: "store-1", source: null }] },
  });
  const adMessage = {
    content: {
      text: "Quero esse!",
      contextInfo: {
        externalAdReply: {
          sourceType: "ad",
          sourceApp: "facebook",
          sourceID: "AD-123",
          title: "iPhone 13 128GB",
        },
      },
    },
  };
  await withFakeSupabase(options, async (fake) => {
    await send(post(inboundPayload(adMessage)));
    assertObjectMatch(fake.rows("crm_leads")[0], {
      source: "meta_ads",
      source_campaign_id: "AD-123",
      source_campaign_title: "iPhone 13 128GB",
    });
    const adPatch = fake.callsTo("crm_leads", "PATCH").find((call) => (call.body as Json).source !== undefined);
    assertObjectMatch(adPatch!.filters, { id: "eq.lead-1", source: "is.null" });
  });
});

Deno.test("an inbound image is stored without the provider URL and recovered in the background", async () => {
  const options = baseOptions({
    external: (call) =>
      call.url.includes("/message/download") ? new Response("boom", { status: 500 }) : null,
  });
  const imageMessage = {
    text: undefined,
    messageType: "ImageMessage",
    mediaType: "image",
    content: { URL: "https://mmg.whatsapp.net/encrypted.enc", mimetype: "image/jpeg" },
  };
  await withFakeSupabase(options, async (fake) => {
    await send(post(inboundPayload(imageMessage)));
    await fake.settle();
    const message = fake.rows("crm_messages")[0];
    assertEquals(message.media_url, null);
    assertEquals((message.webhook_payload as Json).media_storage_pending, true);
    assertEquals(fake.externalCalls("/message/download").length, 1);
    const recovered = fake.rows("crm_event_log").find((row) => row.event_type === "crm_uaz_media_recovered");
    assert(recovered, "expected a crm_uaz_media_recovered event");
    assert((recovered.payload as Json).media_download_error);
  });
});

// ─── Messages we sent from the phone ──────────────────────────────────────────

Deno.test("a message sent from the phone hands the conversation to a human and sends no push", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { body } = await send(post(inboundPayload({ fromMe: true, text: "Bom dia!" })));
    assertEquals(body.direction, "outbound");
    assertObjectMatch(fake.rows("crm_messages")[0], { direction: "outbound", sender_type: "human" });
    assertObjectMatch(fake.callsTo("crm_conversations", "POST")[0].body as Json, { status: "human_handling", ai_enabled: false });
    assertObjectMatch(fake.rows("crm_conversations")[0], { status: "human_handling", ai_enabled: false, unread_count: 0 });
    assertEquals(fake.callsTo("crm_ai_entry_settings").length, 0);
    assertEquals(fake.externalCalls("/functions/v1/push-send").length, 0);
    assertEquals(fake.eventTypes(), ["crm_uaz_outbound_message"]);
  });
});

// ─── Admin finance console ────────────────────────────────────────────────────

const adminOptions = (overrides: Partial<FakeSupabaseOptions> = {}) =>
  baseOptions({ tables: { crm_channels: [channelRow({ is_admin_console: true })] }, ...overrides });

Deno.test("admin console text goes to the finance agent, never to the customer AI or push", async () => {
  await withFakeSupabase(adminOptions(), async (fake) => {
    await send(post(inboundPayload({ text: "saldo do cofre" })));
    assertObjectMatch(fake.rows("crm_conversations")[0], { status: "ai_handling", ai_enabled: true });
    const dispatch = fake.externalCalls("/functions/v1/crm-admin-agent");
    assertEquals(dispatch.length, 1);
    assertObjectMatch(dispatch[0].body as Json, {
      storeId: "store-1",
      channelId: "ch-1",
      senderPhone: "+5585999990000",
      messageContent: "saldo do cofre",
      providerMessageId: "MSG-1",
    });
    assertEquals(fake.callsTo("crm_ai_entry_settings").length, 0);
    assertEquals(fake.externalCalls("/functions/v1/push-send").length, 0);
  });
});

Deno.test("an admin voice note is transcribed, saved on the message and sent to the agent as text", async () => {
  const previousGroqKey = Deno.env.get("GROQ_API_KEY");
  Deno.env.set("GROQ_API_KEY", "fake-groq-key");
  const options = adminOptions({
    external: (call) => {
      if (call.url.includes("/message/download")) {
        return Response.json({ fileURL: "https://cdn.uaz.test/voice.ogg", mimetype: "audio/ogg" });
      }
      if (call.url === "https://cdn.uaz.test/voice.ogg") {
        return new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "audio/ogg" } });
      }
      if (call.url.includes("groq")) return Response.json({ text: "quanto tem no cofre" });
      return null;
    },
  });
  const voiceNote = { text: undefined, messageType: "AudioMessage", mediaType: "ptt" };
  try {
    await withFakeSupabase(options, async (fake) => {
      await send(post(inboundPayload(voiceNote)));
      assertEquals(fake.rows("crm_messages")[0].content, "quanto tem no cofre");
      const transcribed = fake.rows("crm_event_log").find((row) => row.event_type === "crm_admin_agent_audio_transcribed");
      assertObjectMatch(transcribed!.payload as Json, { transcribed: true, chars: 19, error: null });
      const dispatch = fake.externalCalls("/functions/v1/crm-admin-agent")[0];
      assertEquals((dispatch.body as Json).messageContent, "quanto tem no cofre");
    });
  } finally {
    if (previousGroqKey === undefined) Deno.env.delete("GROQ_API_KEY");
    else Deno.env.set("GROQ_API_KEY", previousGroqKey);
  }
});

Deno.test("an admin voice note that cannot be transcribed still reaches the agent with a fallback", async () => {
  const options = adminOptions({
    external: (call) =>
      call.url.includes("/message/download") ? new Response("{}", { status: 200 }) : null,
  });
  const voiceNote = { text: undefined, messageType: "AudioMessage", mediaType: "ptt" };
  await withFakeSupabase(options, async (fake) => {
    await send(post(inboundPayload(voiceNote)));
    const transcribed = fake.rows("crm_event_log").find((row) => row.event_type === "crm_admin_agent_audio_transcribed");
    assertObjectMatch(transcribed!.payload as Json, { transcribed: false, chars: 0 });
    const dispatch = fake.externalCalls("/functions/v1/crm-admin-agent")[0];
    assertEquals(
      (dispatch.body as Json).messageContent,
      "(Enviei um áudio, mas não foi possível entendê-lo. Peça para eu repetir ou escrever a mensagem.)",
    );
  });
});
