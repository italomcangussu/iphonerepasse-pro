import { assertStringIncludes } from "https://deno.land/std@0.168.0/testing/asserts.ts";

const handoffSource = await Deno.readTextFile(new URL("../crm-conversation-handoff/index.ts", import.meta.url));

// crm-send-message itself is covered by behavior in handler.test.ts. This
// textual check of crm-conversation-handoff stays until that function gets
// its own behavior tests (out of this file's scope).
Deno.test("crm-conversation-handoff supports compact target ai payload and summary_short", () => {
  assertStringIncludes(handoffSource, "target");
  assertStringIncludes(handoffSource, "ai_resume_webhook_url");
  assertStringIncludes(handoffSource, "crm_manual_handoff_to_ai");
  assertStringIncludes(handoffSource, "summary_short");
  assertStringIncludes(handoffSource, "buildCompactManualHandoffPayload");
  assertStringIncludes(handoffSource, "pendingCustomerTextForAiHandoffEnriched");
  assertStringIncludes(handoffSource, "buildEnrichedTranscript");
  if (handoffSource.includes("conversation_context: conversationContext")) {
    throw new Error("manual handoff must not send the old large conversation_context payload");
  }
  if (handoffSource.includes("pendingCustomerTextForAiHandoff((rawMessages")) {
    throw new Error("manual handoff must enrich all pending customer messages before dispatch");
  }
});
