// Behavior tests for crm-delete-conversation: deleting a conversation from the
// CRM wipes the whole lead (messages, lead_state, avatar, lead row, n8n agent
// memory) and keeps the ERP customer data. Runs the handler end-to-end against
// the in-memory Supabase (`_shared/testing/fake_supabase.ts`).

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import { type FakeSupabaseOptions, withFakeSupabase } from "../_shared/testing/fake_supabase.ts";
import {
  authedRequest,
  installAuthGate,
  installDeleteSupport,
  json,
  readJson,
  routes,
} from "../_shared/testing/fake_edge_http.ts";
import type { FakeSupabase } from "../_shared/testing/fake_supabase.ts";
import { handler } from "./index.ts";

const URL_ = "https://edge.local/crm-delete-conversation";
const PURGE_URL = "https://n8n.example.test/webhook/apagar";

const baseOptions = (overrides: Partial<FakeSupabaseOptions> = {}): FakeSupabaseOptions => ({
  tables: {
    user_profiles: [{ id: "user-1", role: "seller" }],
    crm_conversations: [
      { id: "conv-1", store_id: "store-1", lead_id: "lead-1" },
      { id: "conv-2", store_id: "store-1", lead_id: "lead-1" },
      { id: "conv-other", store_id: "store-1", lead_id: "lead-2" },
    ],
    crm_messages: [
      { id: "m1", conversation_id: "conv-1", lead_id: "lead-1" },
      { id: "m2", conversation_id: "conv-2", lead_id: null },
      { id: "m3", conversation_id: "conv-orphan", lead_id: "lead-1" },
      { id: "m4", conversation_id: "conv-other", lead_id: "lead-2" },
    ],
    lead_state: [{ lead_id: "lead-1" }, { lead_id: "lead-2" }],
    crm_leads: [
      { id: "lead-1", store_id: "store-1", avatar_storage_path: "avatars/lead-1.jpg", customer_id: "cust-1" },
      { id: "lead-2", store_id: "store-1", avatar_storage_path: null },
    ],
    customers: [{ id: "cust-1", name: "Maria" }],
    sales: [{ id: "sale-1", customer_id: "cust-1" }],
  },
  external: routes([
    ["/storage/v1/object/crm-media", () => json(200, [{ name: "avatars/lead-1.jpg" }])],
    [PURGE_URL, () => json(200, { ok: true })],
  ]),
  ...overrides,
});

const remove = async (fake: FakeSupabase, body: unknown = { conversationId: "conv-1" }, token?: string | null) => {
  installAuthGate();
  installDeleteSupport(fake);
  const response = await handler(authedRequest(URL_, body, token));
  return { status: response.status, body: await readJson(response) };
};

const withPurgeUrl = async (fn: () => Promise<void>) => {
  Deno.env.set("CRM_MEMORY_PURGE_WEBHOOK_URL", PURGE_URL);
  try {
    await fn();
  } finally {
    Deno.env.delete("CRM_MEMORY_PURGE_WEBHOOK_URL");
  }
};

const ids = (rows: Record<string, unknown>[], key = "id") => rows.map((row) => row[key]);

Deno.test("a caller without a valid session gets 401 and nothing is deleted", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    assertEquals((await remove(fake, undefined, null)).status, 401);
    assertEquals(fake.calls.filter((c) => c.method === "DELETE"), []);
  });
});

Deno.test("conversationId is required and must exist", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    assertEquals((await remove(fake, {})).status, 400);
    const missing = await remove(fake, { conversationId: "conv-x" });
    assertEquals(missing.status, 404);
    assertEquals(fake.calls.filter((c) => c.method === "DELETE"), []);
  });
});

Deno.test("deletes every message, the lead_state and the lead, and keeps customer and sales", async () => {
  await withPurgeUrl(async () => {
    await withFakeSupabase(baseOptions(), async (fake) => {
      const { status, body } = await remove(fake);
      assertEquals(status, 200);
      assertObjectMatch(body, {
        success: true,
        conversationId: "conv-1",
        leadId: "lead-1",
        deletedMessages: 3,
        deletedLeadState: true,
        deletedLead: true,
      });
      assertEquals(ids(fake.rows("crm_messages")), ["m4"]);
      assertEquals(ids(fake.rows("lead_state"), "lead_id"), ["lead-2"]);
      assertEquals(ids(fake.rows("crm_leads")), ["lead-2"]);
      assertEquals(fake.rows("customers").length, 1);
      assertEquals(fake.rows("sales").length, 1);
      const touched = new Set(fake.calls.filter((c) => c.method === "DELETE").map((c) => c.target));
      assert(!touched.has("customers") && !touched.has("sales"));
    });
  });
});

Deno.test("the stored avatar is removed after its path lookup and before the lead row is deleted", async () => {
  await withPurgeUrl(async () => {
    await withFakeSupabase(baseOptions(), async (fake) => {
      await remove(fake);
      const order = fake.calls.map((c) => `${c.method} ${c.target ?? new URL(c.url).pathname}`);
      const lookup = order.indexOf("GET crm_leads");
      const avatar = order.findIndex((step) => step.includes("/storage/v1/object/crm-media"));
      const leadDelete = order.indexOf("DELETE crm_leads");
      assert(lookup >= 0 && lookup < avatar && avatar < leadDelete, order.join("\n"));
      assertEquals(fake.externalCalls("/storage/v1/object/crm-media")[0].body, { prefixes: ["avatars/lead-1.jpg"] });
      assertEquals((fake.rows("crm_event_log")[0].payload as Record<string, unknown>).avatar_removed, true);
    });
  });
});

Deno.test("a Storage failure on the avatar does not block the deletion and is audited", async () => {
  const options = baseOptions({
    external: routes([
      ["/storage/v1/object/crm-media", () => json(500, { error: "storage down" })],
      [PURGE_URL, () => json(200, { ok: true })],
    ]),
  });
  await withPurgeUrl(async () => {
    await withFakeSupabase(options, async (fake) => {
      assertEquals((await remove(fake)).status, 200);
      assertEquals(ids(fake.rows("crm_leads")), ["lead-2"]);
      assertEquals((fake.rows("crm_event_log")[0].payload as Record<string, unknown>).avatar_removed, false);
    });
  });
});

Deno.test("the n8n agent memory purge receives the lead_id", async () => {
  await withPurgeUrl(async () => {
    await withFakeSupabase(baseOptions(), async (fake) => {
      const { body } = await remove(fake);
      assertEquals(fake.externalCalls(PURGE_URL).map((c) => c.body), [{ lead_id: "lead-1" }]);
      assertEquals(body.agentMemoryPurge, { attempted: true, ok: true, status: 200 });
    });
  });
});

Deno.test("a failing memory purge never blocks the deletion and is reported", async () => {
  const options = baseOptions({
    external: routes([
      ["/storage/v1/object/crm-media", () => json(200, [])],
      [PURGE_URL, () => {
        throw new Error("n8n unreachable");
      }],
    ]),
  });
  await withPurgeUrl(async () => {
    await withFakeSupabase(options, async (fake) => {
      const { status, body } = await remove(fake);
      assertEquals(status, 200);
      assertEquals(body.agentMemoryPurge, { attempted: true, ok: false, error: "n8n unreachable" });
      assertEquals(ids(fake.rows("crm_leads")), ["lead-2"]);
      assertObjectMatch(fake.rows("crm_event_log")[0].payload as Record<string, unknown>, {
        agent_memory_purge: { attempted: true, ok: false, error: "n8n unreachable" },
      });
    });
  });
});

Deno.test("the audit event keeps the ids in the payload and leaves the FK columns null", async () => {
  // crm_event_log.lead_id/conversation_id are FKs to rows this function just
  // deleted; binding them would violate the FK and drop the audit row.
  await withPurgeUrl(async () => {
    await withFakeSupabase(baseOptions(), async (fake) => {
      await remove(fake);
      const [event] = fake.rows("crm_event_log");
      assertObjectMatch(event, {
        store_id: "store-1",
        event_type: "crm_lead_deleted_from_conversations",
        lead_id: null,
        conversation_id: null,
        payload: {
          lead_id: "lead-1",
          conversation_id: "conv-1",
          conversation_ids: ["conv-1", "conv-2"],
          deleted_lead_state: true,
          deleted_lead: true,
          preserved_customer_data: true,
        },
      });
    });
  });
});
