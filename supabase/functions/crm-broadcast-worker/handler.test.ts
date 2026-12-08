// Behavior tests for crm-broadcast-worker's audience: an explicit `lead_ids`
// list is the whole audience (never widened to the store), and an explicit
// list that is empty or invalid fails the broadcast instead of sending to
// everyone. Runs the handler end-to-end against the in-memory Supabase.

import { assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  type FakeSupabase,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { installRichSelect, readJson } from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

const broadcast = (recipientFilters: unknown) => ({
  id: "b1",
  store_id: "store-1",
  channel_id: "ch-1",
  status: "scheduled",
  scheduled_for: null,
  message_template: "Promoção de iPhone 13!",
  recipient_filters: recipientFilters,
});

const options = (recipientFilters: unknown): FakeSupabaseOptions => ({
  tables: {
    crm_broadcasts: [broadcast(recipientFilters)],
    crm_broadcast_recipients: [],
    crm_leads: [
      { id: "lead-1", store_id: "store-1", source_channel_id: "ch-1", funnel_stage: "novo", is_customer: false },
      { id: "lead-2", store_id: "store-1", source_channel_id: "ch-1", funnel_stage: "novo", is_customer: true },
      { id: "lead-3", store_id: "store-1", source_channel_id: "ch-1", funnel_stage: "proposta", is_customer: false },
      { id: "lead-other-store", store_id: "store-2", source_channel_id: "ch-1", funnel_stage: "novo" },
    ],
    crm_conversations: [],
    crm_channels: [{ id: "ch-1", provider: "uazapi", is_active: true }],
  },
});

const run = async (fake: FakeSupabase) => {
  installRichSelect(fake);
  const response = await handler(new Request("https://edge.local/crm-broadcast-worker", { method: "POST" }));
  return { status: response.status, body: await readJson(response) };
};

const recipientLeads = (fake: FakeSupabase) => fake.rows("crm_broadcast_recipients").map((r) => r.lead_id).sort();
const messageLeads = (fake: FakeSupabase) => fake.rows("crm_messages").map((m) => m.lead_id).sort();

Deno.test("an explicit lead_ids audience sends only to those leads", async () => {
  await withFakeSupabase(options({ lead_ids: ["lead-1", " lead-3 ", "lead-1"] }), async (fake) => {
    const { status, body } = await run(fake);
    assertEquals(status, 200);
    assertObjectMatch(body, { broadcastsProcessed: 1, recipientsSent: 2, recipientsFailed: 0 });
    assertEquals(recipientLeads(fake), ["lead-1", "lead-3"]);
    assertEquals(messageLeads(fake), ["lead-1", "lead-3"]);
    assertEquals(fake.rows("crm_broadcasts")[0].status, "completed");
  });
});

Deno.test("an explicit lead_ids audience never reaches leads of another store", async () => {
  await withFakeSupabase(options({ lead_ids: ["lead-1", "lead-other-store"] }), async (fake) => {
    await run(fake);
    assertEquals(recipientLeads(fake), ["lead-1"]);
  });
});

for (const [label, filters] of [
  ["an empty lead_ids list", { lead_ids: [] }],
  ["a lead_ids list of blanks", { lead_ids: ["", "  "] }],
  ["a lead_ids value that is not a list", { lead_ids: "lead-1" }],
] as const) {
  Deno.test(`${label} fails the broadcast without sending to anyone`, async () => {
    await withFakeSupabase(options(filters), async (fake) => {
      const { body } = await run(fake);
      assertObjectMatch(body, { recipientsSent: 0 });
      assertEquals(fake.rows("crm_broadcasts")[0].status, "failed");
      assertEquals(fake.rows("crm_broadcast_recipients"), []);
      assertEquals(fake.rows("crm_messages"), []);
      assertEquals(fake.callsTo("crm_leads"), []);
      assertObjectMatch(fake.rows("crm_event_log")[0], {
        event_type: "crm_broadcast_failed",
        payload: { broadcast_id: "b1", reason: "invalid_explicit_recipient_filter" },
      });
    });
  });
}

Deno.test("explicit lead_ids that match no lead of the store fail the broadcast", async () => {
  await withFakeSupabase(options({ lead_ids: ["ghost"] }), async (fake) => {
    await run(fake);
    assertEquals(fake.rows("crm_broadcasts")[0].status, "failed");
    assertEquals(fake.rows("crm_messages"), []);
    assertObjectMatch(fake.rows("crm_event_log")[0], {
      event_type: "crm_broadcast_failed",
      payload: { reason: "explicit_recipients_not_found" },
    });
  });
});

Deno.test("without lead_ids the audience is the store filtered by funnel stage and customer flag", async () => {
  await withFakeSupabase(options({ funnel_stage: "novo", is_customer: false }), async (fake) => {
    await run(fake);
    assertEquals(recipientLeads(fake), ["lead-1"]);
  });
  await withFakeSupabase(options({}), async (fake) => {
    await run(fake);
    assertEquals(recipientLeads(fake), ["lead-1", "lead-2", "lead-3"]);
  });
});
