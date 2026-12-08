// When a lookup inside the AI dispatch fails, the dispatch keeps its
// fail-soft behavior (never throws into the webhook) but the failure must be
// visible in crm_event_log — otherwise "the AI did not answer" has no trace.

import { assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import { createServiceClient } from "./crm.ts";
import { dispatchAiInboundIfEligible } from "./crm_ai_inbound_dispatch.ts";
import { json } from "./testing/fake_edge_http.ts";
import { FAKE_SUPABASE_URL, type FakeSupabase, withFakeSupabase } from "./testing/fake_supabase.ts";

const N8N_URL = "https://n8n.example.test/webhook/bia";

const tables = () => ({
  crm_conversations: [{ id: "conv-1", status: "ai_handling", ai_enabled: true }],
  crm_channels: [{ id: "ch-1", ai_resume_webhook_url: N8N_URL }],
  crm_leads: [{ id: "lead-1", store_id: "store-1", name: "Maria" }],
});

/** Makes PostgREST GETs on `table` answer 500 (the error supabase-js returns, not throws). */
const failReadsOf = (table: string) => {
  const inner = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (request.method === "GET" && request.url.startsWith(`${FAKE_SUPABASE_URL}/rest/v1/${table}?`)) {
      return Promise.resolve(json(500, { code: "XX000", message: `${table} unavailable` }));
    }
    return inner(request);
  };
};

const dispatch = () =>
  dispatchAiInboundIfEligible({
    supabase: createServiceClient(),
    conversationId: "conv-1",
    storeId: "store-1",
    channelId: "ch-1",
    leadId: "lead-1",
    messageId: "msg-1",
    content: "Oi, tem iPhone 13?",
    mediaUrl: null,
    mediaType: null,
    rawInbound: {},
    chatid: "5585999990000@s.whatsapp.net",
    phone: "5585999990000",
    providerMessageId: "P1",
    messageAt: "2026-12-08T12:00:00.000Z",
    isFromMe: false,
    senderType: "customer",
    eventOrigin: "direct",
  });

const events = (fake: FakeSupabase, type: string) =>
  fake.rows("crm_event_log").filter((row) => row.event_type === type).map((row) => row.payload as Record<string, unknown>);

Deno.test("an eligibility lookup failure skips the dispatch and logs why", async () => {
  await withFakeSupabase({ tables: tables() }, async (fake) => {
    failReadsOf("crm_conversations");
    await dispatch();
    assertEquals(fake.externalCalls(N8N_URL), []);
    const [skipped] = events(fake, "crm_ai_inbound_dispatch_skipped");
    assertObjectMatch(skipped, {
      conversation_id: "conv-1",
      message_id: "msg-1",
      reason: "eligibility_check_failed",
      error: "crm_conversations unavailable",
    });
  });
});

Deno.test("a conversation that is not under the AI still skips silently (not a failure)", async () => {
  const humanTables = { ...tables(), crm_conversations: [{ id: "conv-1", status: "human_handling", ai_enabled: false }] };
  await withFakeSupabase({ tables: humanTables }, async (fake) => {
    await dispatch();
    assertEquals(fake.externalCalls(N8N_URL), []);
    assertEquals(fake.rows("crm_event_log"), []);
  });
});

Deno.test("a dedup lookup failure still dispatches and records the error on the dispatch event", async () => {
  await withFakeSupabase({ tables: tables() }, async (fake) => {
    failReadsOf("crm_event_log");
    await dispatch();
    assertEquals(fake.externalCalls(N8N_URL).length, 1);
    const [dispatched] = events(fake, "crm_ai_inbound_dispatched");
    assertObjectMatch(dispatched, { dispatched: true, dedup_check_error: "crm_event_log unavailable" });
  });
});

Deno.test("a healthy dispatch records no dedup error", async () => {
  await withFakeSupabase({ tables: tables() }, async (fake) => {
    await dispatch();
    const [dispatched] = events(fake, "crm_ai_inbound_dispatched");
    assertObjectMatch(dispatched, { dispatched: true, dedup_check_error: null });
  });
});
