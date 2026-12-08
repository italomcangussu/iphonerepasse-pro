// Behavior tests for crm-ai-inbound: n8n posts the AI turn result here. It
// records the invocation, sends the reply as the AI, and hands off to a human
// by putting the lead in "transferencia_pendente" (never straight into
// "em_atendimento_humano", which only the "Assumir" click does). Runs the
// handler end-to-end against the in-memory Supabase.

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  type FakeSupabase,
  FAKE_SERVICE_ROLE_KEY,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { json, readJson, routes } from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

type Row = Record<string, unknown>;

const agent = (overrides: Row = {}): Row => ({
  id: "agent-1",
  store_id: "store-1",
  is_active: true,
  behavior_modes: ["auto_response"],
  auto_send_response: true,
  channel_ids: null,
  total_invocations: 4,
  total_successes: 3,
  ...overrides,
});

const baseOptions = (
  { conversation = {}, agents = [agent()], sendAnswer = () => json(200, { success: true }) }: {
    conversation?: Row;
    agents?: Row[];
    sendAnswer?: () => Response;
  } = {},
): FakeSupabaseOptions => ({
  tables: {
    crm_conversations: [{
      id: "conv-1",
      store_id: "store-1",
      lead_id: "lead-1",
      channel_id: "ch-1",
      status: "ai_handling",
      ai_enabled: true,
      lead: { id: "lead-1", name: "Maria", tags: [] },
      ...conversation,
    }],
    crm_leads: [{
      id: "lead-1",
      store_id: "store-1",
      conversation_status: "ia_em_atendimento",
      summary_short: "resumo atual",
    }],
    crm_ai_agent_configs: agents,
  },
  external: routes([["/functions/v1/crm-send-message", sendAnswer]]),
});

const post = async (body: Row) => {
  const response = await handler(
    new Request("https://edge.local/crm-ai-inbound", { method: "POST", body: JSON.stringify(body) }),
  );
  return { status: response.status, body: await readJson(response) };
};

const conversation = (fake: FakeSupabase) => fake.rows("crm_conversations")[0];
const lead = (fake: FakeSupabase) => fake.rows("crm_leads")[0];
const pushes = (fake: FakeSupabase) => fake.externalCalls("/functions/v1/push-send").map((c) => c.body as Row);
const sends = (fake: FakeSupabase) => fake.externalCalls("/functions/v1/crm-send-message");

const assertPendingHandoff = (fake: FakeSupabase) => {
  assertObjectMatch(conversation(fake), { status: "human_handling", ai_enabled: false });
  assertObjectMatch(lead(fake), {
    conversation_status: "transferencia_pendente",
    attendance_owner: "humano_loja",
    last_agent_type: "alana",
  });
  assert(typeof lead(fake).handoff_at === "string");
  const [push] = pushes(fake);
  assertObjectMatch(push, {
    product: "crmplus",
    topic: "transfer_pending",
    notification: { body: "Maria: a IA transferiu esta conversa para atendimento humano.", requireInteraction: true },
  });
};

// ─── Reply and invocation record ──────────────────────────────────────────────

Deno.test("an auto-response agent sends the reply as the AI and records the invocation", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await post({ conversation_id: "conv-1", response_text: "Temos sim!", intent: "estoque" });
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, message_sent: true });

    const [send] = sends(fake);
    assertEquals(send.body, {
      conversationId: "conv-1",
      leadId: "lead-1",
      channelId: "ch-1",
      content: "Temos sim!",
      senderType: "ai_inbound",
    });
    assertObjectMatch(fake.rows("crm_ai_agent_invocations")[0], {
      store_id: "store-1",
      agent_config_id: "agent-1",
      source: "inbound",
      status: "success",
      metadata: { conversation_id: "conv-1", message_sent: true, intent: "estoque" },
    });
    assertObjectMatch(fake.rows("crm_ai_agent_configs")[0], { total_invocations: 5, total_successes: 4 });
  });
});

Deno.test("the reply is sent with the service role bearer", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    const inner = globalThis.fetch;
    let authorization = "";
    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      if (request.url.includes("/functions/v1/crm-send-message")) {
        authorization = request.headers.get("Authorization") || "";
      }
      return inner(request);
    };
    await post({ conversation_id: "conv-1", response_text: "Temos sim!" });
    assertEquals(authorization, `Bearer ${FAKE_SERVICE_ROLE_KEY}`);
  });
});

Deno.test("a human who assumed during the AI turn is not an error: nothing is sent and the invocation is recorded", async () => {
  const sendAnswer = () =>
    json(409, { error: { code: "human_assumed_during_ai_response", message: "Atendimento humano assumiu." } });
  await withFakeSupabase(baseOptions({ sendAnswer }), async (fake) => {
    const { status, body } = await post({ conversation_id: "conv-1", response_text: "Temos sim!" });
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, message_sent: false });
    assertObjectMatch(fake.rows("crm_ai_agent_invocations")[0], { metadata: { message_sent: false } });
  });
});

Deno.test("any other crm-send-message failure answers 500", async () => {
  await withFakeSupabase(baseOptions({ sendAnswer: () => json(502, { error: "uaz down" }) }), async (fake) => {
    const { status } = await post({ conversation_id: "conv-1", response_text: "Temos sim!" });
    assertEquals(status, 500);
    assertEquals(fake.rows("crm_ai_agent_invocations"), []);
  });
});

Deno.test("a conversation not under the AI answers 409 and sends nothing", async () => {
  await withFakeSupabase(baseOptions({ conversation: { status: "human_handling" } }), async (fake) => {
    assertEquals((await post({ conversation_id: "conv-1", response_text: "Temos sim!" })).status, 409);
    assertEquals(sends(fake), []);
  });
});

// ─── AI -> human handoff ──────────────────────────────────────────────────────

for (const metadata of [
  { transfer: true },
  { transfer: "true" },
  { reason: "agent_requested_human_handoff" },
]) {
  Deno.test(`an agent transfer (${JSON.stringify(metadata)}) puts the lead in transferencia_pendente`, async () => {
    await withFakeSupabase(baseOptions(), async (fake) => {
      const { status, body } = await post({ conversation_id: "conv-1", metadata: { ...metadata, channel_id: "ch-1" } });
      assertEquals(status, 200);
      assertObjectMatch(body, { success: true, transferred: true, conversation_status: "transferencia_pendente" });
      assertPendingHandoff(fake);
      assertObjectMatch(fake.rows("crm_event_log")[0], {
        event_type: "ai_escalation",
        payload: { source: "ai_agent_transfer", reason: metadata.reason ?? "agent_requested_human_handoff" },
      });
      assertEquals(sends(fake), []);
    });
  });
}

Deno.test("an agent transfer is honored even when the conversation is not in ai_handling", async () => {
  await withFakeSupabase(baseOptions({ conversation: { status: "open" } }), async (fake) => {
    assertEquals((await post({ conversation_id: "conv-1", metadata: { transfer: true } })).body.transferred, true);
    assertEquals(lead(fake).conversation_status, "transferencia_pendente");
  });
});

Deno.test("a repeated transfer is a no-op and never reverts an assumed conversation to pending", async () => {
  const assumed = { status: "human_handling", ai_enabled: false };
  await withFakeSupabase(baseOptions({ conversation: assumed }), async (fake) => {
    fake.rows("crm_leads")[0].conversation_status = "em_atendimento_humano";
    const { body } = await post({ conversation_id: "conv-1", metadata: { transfer: true } });
    assertObjectMatch(body, { transferred: false, noop: true });
    assertEquals(lead(fake).conversation_status, "em_atendimento_humano");
    assertEquals(pushes(fake), []);
  });
});

Deno.test("a negative-sentiment escalation uses the same pending handoff instead of replying", async () => {
  const agents = [agent({ behavior_modes: ["sentiment_analysis", "auto_response"] })];
  await withFakeSupabase(baseOptions({ agents }), async (fake) => {
    const { status } = await post({ conversation_id: "conv-1", response_text: "Calma!", sentiment: "negative" });
    assertEquals(status, 200);
    assertPendingHandoff(fake);
    assertObjectMatch(fake.rows("crm_event_log")[0], {
      event_type: "ai_escalation",
      payload: { reason: "negative_sentiment" },
    });
    assertEquals(sends(fake), []);
  });
});

// ─── Legacy summaries ─────────────────────────────────────────────────────────

Deno.test("legacy summary fields are ignored: the lead keeps its summary and the event records it", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { body } = await post({
      conversation_id: "conv-1",
      response_text: "Temos sim!",
      summary_short: "resumo novo",
      summary_operational: "operacional novo",
    });
    assertObjectMatch(body, { actions_performed: { legacy_summary_fields_ignored: true } });
    assertEquals(lead(fake).summary_short, "resumo atual");
    assertObjectMatch(fake.rows("crm_event_log")[0], {
      event_type: "crm_ai_inbound_legacy_summary_ignored",
      payload: { legacy_summary_fields_ignored: true, has_summary_short: true, has_summary_operational: true },
    });
    assertObjectMatch(fake.rows("crm_ai_agent_invocations")[0], {
      metadata: { legacy_summary_fields_ignored: true },
    });
  });
});
