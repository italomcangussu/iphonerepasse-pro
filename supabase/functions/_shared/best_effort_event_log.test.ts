// A failed best-effort insert into crm_event_log must leave a trail. The
// row that failed is the event log itself, so the trail is the console; the
// flow (webhook, AI dispatch, push) must still go on.

import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { createServiceClient } from "./crm.ts";
import { insertEventLogBestEffort } from "./best_effort_event_log.ts";
import { dispatchAiInboundIfEligible } from "./crm_ai_inbound_dispatch.ts";
import { applyAiRoutingDecision } from "./crm_ai_routing.ts";
import { type FakeSupabaseOptions, withFakeSupabase } from "./testing/fake_supabase.ts";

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

/** Every crm_event_log insert answers 409: the event_type is already taken. */
const eventLogRejects = (eventTypes: string[], extra: FakeSupabaseOptions["tables"] = {}): FakeSupabaseOptions => ({
  tables: { crm_event_log: eventTypes.map((event_type) => ({ event_type })), ...extra },
  uniques: { crm_event_log: [["event_type"]] },
});

Deno.test("insertEventLogBestEffort reports a database error returned by the insert", async () => {
  await withFakeSupabase(eventLogRejects(["crm_x"]), async () => {
    let ok = true;
    const warnings = await captureWarnings(async () => {
      ok = await insertEventLogBestEffort(createServiceClient(), { event_type: "crm_x" }, "test");
    });
    assertEquals(ok, false);
    assertEquals(warnings.length, 1);
    assertStringIncludes(warnings[0], "[test] failed to log crm_x:");
    assertStringIncludes(warnings[0], "duplicate key");
  });
});

Deno.test("insertEventLogBestEffort reports a thrown client error and never throws", async () => {
  const throwing = {
    from: () => ({
      insert: () => Promise.reject(new Error("socket hang up")),
    }),
  };
  const warnings = await captureWarnings(async () => {
    assertEquals(await insertEventLogBestEffort(throwing, { event_type: "crm_y" }, "test"), false);
  });
  assertStringIncludes(warnings[0], "socket hang up");
});

Deno.test("insertEventLogBestEffort writes the row and stays quiet on success", async () => {
  await withFakeSupabase({}, async (fake) => {
    const warnings = await captureWarnings(async () => {
      assert(await insertEventLogBestEffort(createServiceClient(), { event_type: "crm_z", store_id: "s" }, "test"));
    });
    assertEquals(warnings, []);
    assertEquals(fake.rows("crm_event_log"), [{ id: "crm_event_log-1", event_type: "crm_z", store_id: "s" }]);
  });
});

Deno.test("AI dispatch warns when its skip event cannot be logged", async () => {
  const options = eventLogRejects(["crm_ai_inbound_dispatch_skipped"], {
    crm_conversations: [{ id: "conv-1", status: "ai_handling", ai_enabled: true }],
    crm_channels: [{ id: "ch-1", ai_resume_webhook_url: "http://not-https.test/hook" }],
  });
  await withFakeSupabase(options, async () => {
    const warnings = await captureWarnings(() =>
      dispatchAiInboundIfEligible({
        supabase: createServiceClient(),
        conversationId: "conv-1",
        storeId: "store-1",
        channelId: "ch-1",
        leadId: "lead-1",
        messageId: "msg-1",
        content: "oi",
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
      })
    );
    assertEquals(warnings.length, 1);
    assertStringIncludes(warnings[0], "failed to log crm_ai_inbound_dispatch_skipped");
  });
});

Deno.test("AI routing warns when its decision event cannot be logged", async () => {
  await withFakeSupabase(eventLogRejects(["crm_ai_routing_decision"]), async () => {
    const warnings = await captureWarnings(() =>
      applyAiRoutingDecision({
        supabase: createServiceClient(),
        decision: {
          target: "human",
          reason: "store_force_human",
          channelMode: "inherit",
          storeFallbackMode: "force_human",
          webhookUrl: null,
        },
        conversationId: "conv-1",
        leadId: "lead-1",
        storeId: "store-1",
        channelId: "ch-1",
      })
    );
    assertEquals(warnings.length, 1);
    assertStringIncludes(warnings[0], "failed to log crm_ai_routing_decision");
  });
});
