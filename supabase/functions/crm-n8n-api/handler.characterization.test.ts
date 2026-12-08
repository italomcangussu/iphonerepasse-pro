// Characterization tests for crm-n8n-api, the callback API n8n calls.
//
// They run `handler` end-to-end against the in-memory Supabase
// (`_shared/testing/fake_supabase.ts`) and pin what each action does TODAY:
// the auth gate, the RPC or table it writes, the arguments, the response.

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  FAKE_SUPABASE_URL,
  type FakeSupabase,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { handler } from "./index.ts";

type Json = Record<string, unknown>;

const N8N_KEY = "n8n-test-key";
const ENDPOINT = "https://edge.local/crm-n8n-api";

const post = (body: unknown, headers: Record<string, string> = { "x-api-key": N8N_KEY }): Request =>
  new Request(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const send = async (request: Request): Promise<{ status: number; body: Json }> => {
  const response = await handler(request);
  const text = await response.text();
  return { status: response.status, body: text.startsWith("{") ? JSON.parse(text) : { text } };
};

const signedInUser = (call: { url: string }): Response | null =>
  call.url.startsWith(`${FAKE_SUPABASE_URL}/auth/v1/user`)
    ? new Response(JSON.stringify({ id: "user-1", aud: "authenticated" }), { status: 200 })
    : null;

const storedLead = (overrides: Json = {}): Json => ({
  id: "lead-1",
  store_id: "store-1",
  phone: "+5585999990000",
  name: "Maria",
  funnel_stage: "novo",
  sales_stage: "descoberta",
  summary_short: "quer iPhone 13",
  ...overrides,
});

const baseOptions = (overrides: Partial<FakeSupabaseOptions> = {}): FakeSupabaseOptions => ({
  tables: { user_profiles: [{ id: "user-1", role: "seller" }], crm_leads: [storedLead()] },
  rpc: { upsert_crm_lead: () => "lead-1", crm_upsert_lead_by_identity_rpc: () => "lead-1" },
  external: signedInUser,
  ...overrides,
});

const withApi = async (
  options: FakeSupabaseOptions,
  fn: (fake: FakeSupabase) => Promise<void>,
): Promise<void> => {
  const previous = Deno.env.get("CRM_N8N_API_KEY");
  Deno.env.set("CRM_N8N_API_KEY", N8N_KEY);
  try {
    await withFakeSupabase(options, fn);
  } finally {
    if (previous === undefined) Deno.env.delete("CRM_N8N_API_KEY");
    else Deno.env.set("CRM_N8N_API_KEY", previous);
  }
};

const rpcArgs = (fake: FakeSupabase, name: string): Json[] =>
  fake.callsTo(`rpc:${name}`).map((call) => call.body as Json);

const rpcFailure = (message: string) => () => {
  throw new Error(message);
};

// ─── Gate ─────────────────────────────────────────────────────────────────────

Deno.test("GET answers the service health without auth", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(new Request(ENDPOINT));
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, service: "crm-n8n-api", providers: ["uazapi", "instagram_official"] });
    assert(typeof body.now === "string");
  });
});

Deno.test("other methods answer 405", async () => {
  await withApi(baseOptions(), async () => {
    const { status } = await send(new Request(ENDPOINT, { method: "PATCH" }));
    assertEquals(status, 405);
  });
});

Deno.test("a POST without x-api-key or bearer answers 401", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { status, body } = await send(post({ action: "get_statistics", storeId: "store-1" }, {}));
    assertEquals(status, 401);
    assertEquals(body.error, "Unauthorized. Use x-api-key ou Bearer válido.");
    assertEquals(fake.callsTo("rpc:get_crm_statistics").length, 0);
  });
});

Deno.test("a wrong x-api-key answers 401", async () => {
  await withApi(baseOptions(), async () => {
    const { status } = await send(post({ action: "get_statistics", storeId: "store-1" }, { "x-api-key": "nope" }));
    assertEquals(status, 401);
  });
});

Deno.test("a valid bearer token is accepted instead of the key", async () => {
  await withApi(baseOptions({ rpc: { get_crm_statistics: () => ({ leads: 3 }) } }), async () => {
    const { status, body } = await send(post({ action: "get_statistics", storeId: "store-1" }, { Authorization: "Bearer t" }));
    assertEquals(status, 200);
    assertEquals(body, { success: true, data: { leads: 3 } });
  });
});

Deno.test("an unparseable body, a missing action and an unknown action answer 400", async () => {
  await withApi(baseOptions(), async () => {
    assertEquals((await send(post("{bad"))).body.error, "Invalid JSON body.");
    assertEquals((await send(post({ payload: {} }))).body.error, "action é obrigatório.");
    const unknown = await send(post({ action: "explode" }));
    assertEquals(unknown.status, 400);
    assertEquals(unknown.body.error, "Ação não suportada: explode");
  });
});

// ─── upsert_lead ──────────────────────────────────────────────────────────────

Deno.test("upsert_lead normalizes the phone before upsert_crm_lead", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { status } = await send(post({
      action: "upsert_lead",
      storeId: "store-1",
      payload: { phone: "(85) 99999-0000", name: "Maria", channelId: "ch-1", utmSource: "ig", firstMessage: "oi" },
    }));
    assertEquals(status, 200);
    assertEquals(rpcArgs(fake, "upsert_crm_lead"), [{
      p_store_id: "store-1",
      p_phone: "+5585999990000",
      p_name: "Maria",
      p_contact_id: null,
      p_entity_id: null,
      p_channel_id: "ch-1",
      p_email: null,
      p_utm_source: "ig",
      p_utm_campaign: null,
      p_utm_medium: null,
      p_utm_content: null,
      p_utm_term: null,
      p_first_message: "oi",
      p_intent: null,
    }]);
  });
});

Deno.test("upsert_lead answers the full crm_leads row of the upserted lead", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { body } = await send(post({ action: "upsert_lead", storeId: "store-1", payload: { phone: "85999990000" } }));
    assertEquals(body, { success: true, leadId: "lead-1", lead: storedLead() });
    const read = fake.callsTo("crm_leads", "GET")[0];
    assertEquals(read.filters, { id: "eq.lead-1" });
    assertEquals(new URL(read.url).searchParams.get("select"), "*");
  });
});

Deno.test("upsert_lead by identity normalizes a phone identity and the phone", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { body } = await send(post({
      action: "upsert_lead",
      storeId: "store-1",
      payload: { identityType: "phone", identityValue: "85 99999-0000", phone: "5585999990000", intent: "compra" },
    }));
    assertEquals(body.lead, storedLead());
    assertObjectMatch(rpcArgs(fake, "crm_upsert_lead_by_identity_rpc")[0], {
      p_store_id: "store-1",
      p_identity_type: "phone",
      p_identity_value: "+5585999990000",
      p_phone: "+5585999990000",
      p_intent: "compra",
    });
    assertEquals(fake.callsTo("rpc:upsert_crm_lead").length, 0);
  });
});

Deno.test("upsert_lead by a non-phone identity keeps the identity value as sent", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({
      action: "upsert_lead",
      storeId: "store-1",
      payload: { identity_type: "instagram", identity_value: "ig-123" },
    }));
    assertObjectMatch(rpcArgs(fake, "crm_upsert_lead_by_identity_rpc")[0], {
      p_identity_type: "instagram",
      p_identity_value: "ig-123",
      p_phone: null,
    });
  });
});

Deno.test("upsert_lead requires storeId, a valid provider and a phone or identity", async () => {
  await withApi(baseOptions(), async (fake) => {
    const noStore = await send(post({ action: "upsert_lead", payload: { phone: "85999990000" } }));
    assertEquals(noStore.status, 400);
    assertEquals(noStore.body.error, "storeId é obrigatório para upsert_lead.");
    const badProvider = await send(post({ action: "upsert_lead", storeId: "store-1", payload: { phone: "85999990000", provider: "zapi" } }));
    assertEquals(badProvider.status, 422);
    const noPhone = await send(post({ action: "upsert_lead", storeId: "store-1", payload: { name: "Ana" } }));
    assertEquals(noPhone.status, 400);
    assertEquals(noPhone.body.error, "phone é obrigatório quando identity não for informado.");
    assertEquals(fake.callsTo("rpc:upsert_crm_lead").length, 0);
  });
});

Deno.test("upsert_lead answers 500 when the upsert RPC fails", async () => {
  await withApi(baseOptions({ rpc: { upsert_crm_lead: rpcFailure("upsert down") } }), async () => {
    const { status, body } = await send(post({ action: "upsert_lead", storeId: "store-1", payload: { phone: "85999990000" } }));
    assertEquals(status, 500);
    assert(String(body.error).includes("upsert down"));
  });
});

Deno.test("CURRENT BEHAVIOR: upsert_lead answers lead null when the row is not found", async () => {
  await withApi(baseOptions({ rpc: { upsert_crm_lead: () => "lead-missing" } }), async () => {
    const { status, body } = await send(post({ action: "upsert_lead", storeId: "store-1", payload: { phone: "85999990000" } }));
    assertEquals(status, 200);
    assertEquals(body, { success: true, leadId: "lead-missing", lead: null });
  });
});

// ─── publish_event ────────────────────────────────────────────────────────────

Deno.test("publish_event writes the event to crm_event_log", async () => {
  await withApi(baseOptions(), async (fake) => {
    const payload = { eventType: "lead_hot", webhookUrl: "https://hook.test", channelId: "ch-1", leadId: "lead-1", conversationId: "c-1" };
    const { status, body } = await send(post({ action: "publish_event", storeId: "store-1", payload }));
    assertEquals(status, 200);
    const [row] = fake.rows("crm_event_log");
    assertEquals(body, { success: true, eventId: row.id });
    assertObjectMatch(row, {
      store_id: "store-1",
      event_type: "lead_hot",
      payload,
      is_outbound: true,
      webhook_url: "https://hook.test",
      channel_id: "ch-1",
      lead_id: "lead-1",
      conversation_id: "c-1",
    });
  });
});

Deno.test("publish_event defaults the type and honors is_outbound false", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({ action: "publish_event", storeId: "store-1", payload: { is_outbound: false } }));
    assertObjectMatch(fake.rows("crm_event_log")[0], { event_type: "crm_external_event", is_outbound: false, lead_id: null });
  });
});

Deno.test("publish_event requires storeId", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { status } = await send(post({ action: "publish_event", payload: {} }));
    assertEquals(status, 400);
    assertEquals(fake.rows("crm_event_log").length, 0);
  });
});

// ─── schedule_message ─────────────────────────────────────────────────────────

Deno.test("schedule_message stores a pending message in the lead's store", async () => {
  await withApi(baseOptions(), async (fake) => {
    const payload = { leadId: "lead-1", scheduledFor: "2026-12-10T12:00:00Z", content: "Oi!", mediaUrl: "https://m.test/a.jpg", mediaType: "image" };
    const { status, body } = await send(post({ action: "schedule_message", payload }));
    assertEquals(status, 200);
    const [row] = fake.rows("crm_scheduled_messages");
    assertEquals(body, { success: true, scheduledMessageId: row.id });
    assertObjectMatch(row, {
      lead_id: "lead-1",
      store_id: "store-1",
      conversation_id: null,
      channel_id: null,
      message_content: "Oi!",
      media_url: "https://m.test/a.jpg",
      media_type: "image",
      metadata: payload,
      scheduled_for: "2026-12-10T12:00:00Z",
      status: "pending",
    });
  });
});

Deno.test("schedule_message requires lead, date and content, and a known lead", async () => {
  await withApi(baseOptions(), async (fake) => {
    const missing = await send(post({ action: "schedule_message", payload: { lead_id: "lead-1", content: "x" } }));
    assertEquals(missing.status, 400);
    assertEquals(missing.body.error, "lead_id, scheduled_for e message_content são obrigatórios.");
    const unknown = await send(post({ action: "schedule_message", payload: { lead_id: "nope", scheduled_for: "2026-12-10", message_content: "x" } }));
    assertEquals(unknown.status, 404);
    assertEquals(unknown.body.error, "Lead não encontrado.");
    assertEquals(fake.rows("crm_scheduled_messages").length, 0);
  });
});

// ─── RPC passthrough actions ──────────────────────────────────────────────────

type RpcCase = { action: string; storeId?: string; payload: Json; rpc: string; args: Json; result: unknown; response: Json; missingError: string };

const RPC_CASES: RpcCase[] = [
  {
    action: "get_statistics", storeId: "store-1", payload: {}, rpc: "get_crm_statistics",
    args: { p_store_id: "store-1" }, result: { leads: 1 }, response: { success: true, data: { leads: 1 } },
    missingError: "storeId é obrigatório para get_statistics.",
  },
  {
    action: "prepare_broadcast", payload: { broadcastId: "b-1" }, rpc: "prepare_broadcast_recipients",
    args: { p_broadcast_id: "b-1" }, result: "12", response: { success: true, recipientsPrepared: 12 },
    missingError: "broadcast_id é obrigatório.",
  },
  {
    action: "broadcast_stats", payload: { broadcast_id: "b-1" }, rpc: "get_broadcast_stats",
    args: { p_broadcast_id: "b-1" }, result: { sent: 2 }, response: { success: true, data: { sent: 2 } },
    missingError: "broadcast_id é obrigatório.",
  },
  {
    action: "cancel_broadcast", payload: { broadcast_id: "b-1" }, rpc: "cancel_broadcast",
    args: { p_broadcast_id: "b-1" }, result: true, response: { success: true, data: true },
    missingError: "broadcast_id é obrigatório.",
  },
  {
    action: "sync_campaign_tags", storeId: "store-1", payload: { mappings: ["not-an-object"] }, rpc: "sync_crm_campaign_tag_mappings",
    args: { p_store_id: "store-1", p_mappings: {} }, result: { synced: 0 }, response: { success: true, data: { synced: 0 } },
    missingError: "storeId é obrigatório para sync_campaign_tags.",
  },
  {
    action: "test_webhook", payload: { subscriptionId: "sub-1" }, rpc: "test_webhook_subscription",
    args: { p_subscription_id: "sub-1" }, result: { ok: true }, response: { success: true, data: { ok: true } },
    missingError: "subscription_id é obrigatório.",
  },
];

for (const testCase of RPC_CASES) {
  Deno.test(`${testCase.action} calls ${testCase.rpc} and answers its result`, async () => {
    await withApi(baseOptions({ rpc: { [testCase.rpc]: () => testCase.result } }), async (fake) => {
      const { status, body } = await send(post({ action: testCase.action, storeId: testCase.storeId, payload: testCase.payload }));
      assertEquals(status, 200);
      assertEquals(body, testCase.response);
      assertEquals(rpcArgs(fake, testCase.rpc), [testCase.args]);
    });
  });

  Deno.test(`${testCase.action} without its id answers 400`, async () => {
    await withApi(baseOptions(), async (fake) => {
      const { status, body } = await send(post({ action: testCase.action, payload: {} }));
      assertEquals(status, 400);
      assertEquals(body.error, testCase.missingError);
      assertEquals(fake.callsTo(`rpc:${testCase.rpc}`).length, 0);
    });
  });

  Deno.test(`${testCase.action} answers 500 when ${testCase.rpc} fails`, async () => {
    await withApi(baseOptions({ rpc: { [testCase.rpc]: rpcFailure("rpc down") } }), async () => {
      const { status } = await send(post({ action: testCase.action, storeId: testCase.storeId, payload: testCase.payload }));
      assertEquals(status, 500);
    });
  });
}
