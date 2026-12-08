// crm-admin-agent audit events (crm_admin_agent_turn / _send_failed) are
// best-effort: the webhook always gets 200, but a failed audit insert must
// leave a trail in the console instead of vanishing. Runs the handler against
// the in-memory Supabase with an unauthorized sender (no LLM involved).

import { assertEquals, assertObjectMatch, assertStringIncludes } from "jsr:@std/assert@1";
import {
  FAKE_SERVICE_ROLE_KEY,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { json, readJson, routes } from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

const turn = {
  storeId: "store-1",
  channelId: "ch-admin",
  conversationId: "conv-1",
  leadId: "lead-1",
  senderPhone: "5585900000000",
  messageContent: "saldo do cofre",
  providerMessageId: "P1",
};

const options = (
  { sendAnswer = () => json(200, { success: true }), takenEventTypes = [] as string[] } = {},
): FakeSupabaseOptions => ({
  tables: {
    admin_agent_numbers: [],
    crm_event_log: takenEventTypes.map((event_type) => ({ event_type })),
  },
  uniques: { crm_event_log: [["event_type"]] },
  external: routes([["/functions/v1/crm-send-message", sendAnswer]]),
});

const post = async () => {
  const response = await handler(
    new Request("https://edge.local/crm-admin-agent", {
      method: "POST",
      headers: { Authorization: `Bearer ${FAKE_SERVICE_ROLE_KEY}` },
      body: JSON.stringify(turn),
    }),
  );
  return { status: response.status, body: await readJson(response) };
};

const captureWarnings = async (fn: () => Promise<void>): Promise<string[]> => {
  const original = console.warn;
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  try {
    await fn();
  } finally {
    console.warn = original;
  }
  return warnings;
};

Deno.test("an unauthorized sender gets the denial reply and the turn is audited", async () => {
  await withFakeSupabase(options(), async (fake) => {
    const { status, body } = await post();
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, authorized: false, replied: true });
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").length, 1);
    const turnEvent = fake.rows("crm_event_log").find((row) => row.event_type === "crm_admin_agent_turn");
    assertObjectMatch(turnEvent!, {
      store_id: "store-1",
      is_outbound: false,
      channel_id: null,
      lead_id: null,
      conversation_id: null,
      payload: { authorized: false, conversationId: "conv-1" },
    });
  });
});

Deno.test("a failed reply is audited as crm_admin_agent_send_failed and the webhook still gets 200", async () => {
  await withFakeSupabase(options({ sendAnswer: () => json(500, { error: "down" }) }), async (fake) => {
    assertEquals((await post()).status, 200);
    const failed = fake.rows("crm_event_log").find((row) => row.event_type === "crm_admin_agent_send_failed");
    assertStringIncludes(String((failed!.payload as Record<string, unknown>).error), "crm-send-message failed: 500");
  });
});

Deno.test("a turn audit that cannot be written is warned in the console and the webhook still gets 200", async () => {
  await withFakeSupabase(options({ takenEventTypes: ["crm_admin_agent_turn"] }), async () => {
    let status = 0;
    const warnings = await captureWarnings(async () => {
      status = (await post()).status;
    });
    assertEquals(status, 200);
    assertEquals(warnings.length, 1);
    assertStringIncludes(warnings[0], "[crm-admin-agent] failed to log crm_admin_agent_turn:");
  });
});

Deno.test("a send-failure audit that cannot be written is warned in the console", async () => {
  const opts = options({ sendAnswer: () => json(500, { error: "down" }), takenEventTypes: ["crm_admin_agent_send_failed"] });
  await withFakeSupabase(opts, async () => {
    const warnings = await captureWarnings(async () => {
      assertEquals((await post()).status, 200);
    });
    assertEquals(warnings.length, 1);
    assertStringIncludes(warnings[0], "[crm-admin-agent] failed to log crm_admin_agent_send_failed:");
  });
});
