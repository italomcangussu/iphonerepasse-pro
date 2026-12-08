const MANUAL_HANDOFF_DEDUP_WINDOW_MS = 30_000;
const RAW_INBOUND_MAX_BYTES = 64 * 1024;
const DISPATCH_FETCH_TIMEOUT_MS = 15_000;

import { insertEventLogBestEffort } from "./best_effort_event_log.ts";
import {
  buildCompactAiInboundPayload,
  readEnv,
  resolveMessageTextForAi,
  type CrmAiReplyContext,
  type CrmAiMessageRow,
} from "./crm_ai_payload.ts";

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function truncateRawInbound(raw: unknown): unknown {
  try {
    const serialized = JSON.stringify(raw);
    if (serialized.length <= RAW_INBOUND_MAX_BYTES) return raw;
    return {
      _truncated: true,
      size_bytes: serialized.length,
      preview: serialized.slice(0, 1024),
    };
  } catch {
    return { _truncated: true, size_bytes: -1, preview: null };
  }
}

function webhookUrlHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "unknown";
  }
}

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : String(err || "unknown_error");

function isAiDispatchMediaType(mediaType: string | null | undefined): boolean {
  const normalized = String(mediaType || "").trim().toLowerCase();
  if (!normalized) return false;
  return !(normalized === "text" || normalized === "conversation" || normalized === "chat");
}

/** Event-log write that never blocks the dispatch; failures go to the console. */
async function safeLog(args: {
  supabase: any;
  storeId: string;
  eventType: string;
  payload: Record<string, unknown>;
}) {
  await insertEventLogBestEffort(args.supabase, {
    store_id: args.storeId,
    event_type: args.eventType,
    is_outbound: false,
    processed: true,
    processed_at: new Date().toISOString(),
    payload: args.payload,
  }, "crm_ai_inbound_dispatch");
}

export async function resolveLastMessageIdForAi(args: {
  supabase: any;
  leadId: string;
  currentMessageId?: string | null;
  currentProviderMessageId?: string | null;
}): Promise<{ id: string; at: string | null } | null> {
  const leadId = compactText(args.leadId);
  if (!leadId) return null;

  const currentMessageId = compactText(args.currentMessageId);
  const currentProviderMessageId = compactText(args.currentProviderMessageId);

  try {
    let query = args.supabase
      .from("crm_messages")
      .select("id,provider_message_id,created_at")
      .eq("lead_id", leadId)
      .not("provider_message_id", "is", null);

    if (currentMessageId) query = query.neq("id", currentMessageId);
    if (currentProviderMessageId) query = query.neq("provider_message_id", currentProviderMessageId);

    const { data } = await query
      .order("created_at", { ascending: false })
      .limit(5);
    const rows = Array.isArray(data) ? data : data ? [data] : [];
    for (const row of rows.map(asRecord)) {
      const providerMessageId = compactText(row.provider_message_id);
      if (providerMessageId) {
        return {
          id: providerMessageId,
          at: compactText(row.created_at),
        };
      }
    }
  } catch (err) {
    // Intentional fail-soft: last_messageid is optional context for the AI
    // and must never block the dispatch. The dispatch event records it as null.
    console.warn("[crm_ai_inbound_dispatch] last messageid lookup failed:", err);
  }

  return null;
}

export interface AiInboundDispatchArgs {
  supabase: any;
  conversationId: string;
  storeId: string;
  channelId: string;
  leadId: string;
  messageId: string;
  content: string;
  mediaUrl: string | null;
  mediaType: string | null;
  rawInbound: unknown;
  chatid: string;
  phone: string;
  providerMessageId: string | null;
  messageAt: string;
  isFromMe: boolean;
  senderType: string;
  eventOrigin: string | null;
  instagramUserId?: string | null;
  instagramUsername?: string | null;
  replyToProviderMessageId?: string | null;
  replyPreviewText?: string | null;
}

const compactText = (value: unknown, max = 300): string | null => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max).trim() : null;
};

type ReplyLookupArgs = {
  supabase: any;
  channelId: string;
  conversationId: string;
  replyToProviderMessageId: string | null | undefined;
  replyPreviewText: string | null | undefined;
};

async function lookupReplyTarget(args: ReplyLookupArgs, scope: "channel" | "conversation") {
  const query = args.supabase
    .from("crm_messages")
    .select("id,content,direction,sender_type,created_at")
    .eq("provider_message_id", String(args.replyToProviderMessageId || "").trim())
    .limit(1);

  if (scope === "channel") {
    return await query.eq("channel_id", args.channelId).maybeSingle();
  }

  return await query.eq("conversation_id", args.conversationId).maybeSingle();
}

export async function resolveReplyContextForAi(args: ReplyLookupArgs): Promise<CrmAiReplyContext | null> {
  const targetProviderMessageId = compactText(args.replyToProviderMessageId);
  if (!targetProviderMessageId) return null;

  try {
    const channelResult = await lookupReplyTarget(args, "channel");
    const channelRow = asRecord(channelResult?.data);
    if (channelRow.id) {
      return {
        target_provider_message_id: targetProviderMessageId,
        target_message_id: compactText(channelRow.id),
        target_text: compactText(channelRow.content),
        target_direction: compactText(channelRow.direction),
        target_sender_type: compactText(channelRow.sender_type),
        target_created_at: compactText(channelRow.created_at),
        preview_source: "db_lookup",
      };
    }

    const conversationResult = await lookupReplyTarget(args, "conversation");
    const conversationRow = asRecord(conversationResult?.data);
    if (conversationRow.id) {
      return {
        target_provider_message_id: targetProviderMessageId,
        target_message_id: compactText(conversationRow.id),
        target_text: compactText(conversationRow.content),
        target_direction: compactText(conversationRow.direction),
        target_sender_type: compactText(conversationRow.sender_type),
        target_created_at: compactText(conversationRow.created_at),
        preview_source: "db_lookup",
      };
    }
  } catch (err) {
    // Intentional fail-soft: falls through to the reply preview text below,
    // and the dispatch event records the resulting reply_context_source.
    console.warn("[crm_ai_inbound_dispatch] reply context lookup failed:", err);
  }

  const previewText = compactText(args.replyPreviewText);
  return {
    target_provider_message_id: targetProviderMessageId,
    target_message_id: null,
    target_text: previewText,
    target_direction: null,
    target_sender_type: null,
    target_created_at: null,
    preview_source: previewText ? "reply_preview_text" : "missing",
  };
}

type DispatchGate =
  | { proceed: true; webhookUrl: string }
  | { proceed: false; skipReason?: string; error?: string };

async function logDispatchSkipped(args: AiInboundDispatchArgs, reason: string, error?: string) {
  await safeLog({
    supabase: args.supabase,
    storeId: args.storeId,
    eventType: "crm_ai_inbound_dispatch_skipped",
    payload: {
      conversation_id: args.conversationId,
      lead_id: args.leadId,
      channel_id: args.channelId,
      message_id: args.messageId,
      reason,
      ...(error === undefined ? {} : { error }),
    },
  });
}

const aiOwnsConversation = (conversation: unknown): boolean => {
  const row = asRecord(conversation);
  return row.status === "ai_handling" && row.ai_enabled === true;
};

/** The AI still owns the conversation and the channel has an HTTPS n8n webhook. */
async function checkDispatchEligibility(args: AiInboundDispatchArgs): Promise<DispatchGate> {
  try {
    const [convResult, channelResult] = await Promise.all([
      args.supabase
        .from("crm_conversations")
        .select("status, ai_enabled")
        .eq("id", args.conversationId)
        .maybeSingle(),
      args.supabase
        .from("crm_channels")
        .select("ai_resume_webhook_url")
        .eq("id", args.channelId)
        .maybeSingle(),
    ]);

    const lookupError = convResult.error || channelResult.error;
    if (lookupError) throw new Error(lookupError.message || "eligibility_lookup_failed");

    if (!aiOwnsConversation(convResult.data)) return { proceed: false };

    const rawUrl = String(asRecord(channelResult.data).ai_resume_webhook_url || "").trim();
    if (!rawUrl.startsWith("https://")) return { proceed: false, skipReason: "invalid_webhook_url" };
    return { proceed: true, webhookUrl: rawUrl };
  } catch (err) {
    // Fail-soft by design (the webhook must not fail because of the AI), but
    // logged: without this row "the AI did not answer" has no explanation.
    return { proceed: false, skipReason: "eligibility_check_failed", error: errorMessage(err) };
  }
}

/** A manual handoff to the AI in the last 30s already dispatched this turn. */
async function checkRecentManualHandoff(
  args: AiInboundDispatchArgs,
): Promise<{ recent: boolean; error: string | null }> {
  try {
    const windowStart = new Date(Date.now() - MANUAL_HANDOFF_DEDUP_WINDOW_MS).toISOString();
    const { data: recentHandoff, error: dedupLookupError } = await args.supabase
      .from("crm_event_log")
      .select("id")
      .eq("event_type", "crm_manual_handoff_to_ai")
      .eq("store_id", args.storeId)
      .filter("payload->>conversation_id", "eq", args.conversationId)
      .gte("created_at", windowStart)
      .limit(1)
      .maybeSingle();
    if (dedupLookupError) throw new Error(dedupLookupError.message || "dedup_lookup_failed");
    return { recent: Boolean((recentHandoff as Record<string, unknown> | null)?.id), error: null };
  } catch (err) {
    // Fail-open on purpose: a possible duplicate AI turn is cheaper than a
    // customer left unanswered. The error rides on the dispatch event.
    return { recent: false, error: errorMessage(err) };
  }
}

export async function dispatchAiInboundIfEligible(
  args: AiInboundDispatchArgs,
): Promise<void> {
  const {
    supabase,
    conversationId,
    storeId,
    channelId,
    leadId,
    messageId,
  } = args;

  if (args.isFromMe) return;
  if (args.senderType !== "customer") return;
  if (args.eventOrigin === "reaction") return;

  const gate = await checkDispatchEligibility(args);
  if (!gate.proceed) {
    if (gate.skipReason) await logDispatchSkipped(args, gate.skipReason, gate.error);
    return;
  }
  const webhookUrl = gate.webhookUrl;

  const dedup = await checkRecentManualHandoff(args);
  if (dedup.recent) {
    await logDispatchSkipped(args, "recent_manual_handoff");
    return;
  }
  const dedupCheckError = dedup.error;

  let leadDetail: Record<string, unknown> | null = null;
  let leadDetailError: string | null = null;
  try {
    const { data: leadRow } = await supabase
      .from("crm_leads")
      .select("*")
      .eq("id", leadId)
      .eq("store_id", storeId)
      .maybeSingle();
    leadDetail = (leadRow as Record<string, unknown> | null) || null;
  } catch (err) {
    leadDetailError = err instanceof Error ? err.message : String(err || "lead_detail_fetch_failed");
  }

  const phoneDigits = args.phone.replace(/\D/g, "");
  const chatid = args.chatid || (phoneDigits ? `${phoneDigits}@s.whatsapp.net` : args.phone);
  const hasMedia = Boolean(args.mediaUrl || isAiDispatchMediaType(args.mediaType));
  const senderName = String(leadDetail?.name || "").trim() || "Cliente";
  const messageTimestamp = Date.parse(args.messageAt) || Date.now();
  const lastMessage = await resolveLastMessageIdForAi({
    supabase,
    leadId,
    currentMessageId: messageId,
    currentProviderMessageId: args.providerMessageId,
  });
  const lastMessageId = lastMessage?.id ?? null;
  const lastMessageIdAt = lastMessage?.at ?? null;
  const replyContext = await resolveReplyContextForAi({
    supabase,
    channelId,
    conversationId,
    replyToProviderMessageId: args.replyToProviderMessageId,
    replyPreviewText: args.replyPreviewText,
  });
  const messageResolution = await resolveMessageTextForAi({
    message: {
      id: messageId,
      direction: "inbound",
      sender_type: "customer",
      content: args.content,
      created_at: args.messageAt,
      media_url: args.mediaUrl,
      media_type: args.mediaType,
      provider_message_id: args.providerMessageId,
      event_origin: args.eventOrigin,
    } satisfies CrmAiMessageRow,
    env: readEnv(),
  });

  const triggerPayload: Record<string, unknown> = {
    ...buildCompactAiInboundPayload({
      instanceName: String(leadDetail?.entity_id || "").trim() || "crm",
      storeId,
      leadId: phoneDigits || leadId,
      leadSummaryShort: String(leadDetail?.summary_short || ""),
      senderName,
      chatid,
      conversationId,
      channelId,
      messageId,
      providerMessageId: args.providerMessageId,
      lastMessageId,
      lastMessageIdAt,
      messageText: messageResolution.text,
      mediaUrl: args.mediaUrl,
      mediaType: args.mediaType,
      enrichment: {
        textSource: messageResolution.textSource,
        mediaKind: messageResolution.mediaKind,
        usedFallback: messageResolution.usedFallback,
        error: messageResolution.error,
      },
      timestamp: messageTimestamp,
      instagramUserId: args.instagramUserId ?? null,
      instagramUsername: args.instagramUsername ?? null,
      replyContext,
      adContext: leadDetail?.source_ad_context ?? null,
    }),
    raw_inbound: truncateRawInbound(args.rawInbound),
  };

  let dispatched = false;
  let statusCode: number | null = null;
  let dispatchError: string | null = null;
  let responseBody: string | null = null;

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(triggerPayload),
      signal: AbortSignal.timeout(DISPATCH_FETCH_TIMEOUT_MS),
    });
    statusCode = response.status;
    responseBody = (await response.text()).slice(0, 1000);
    dispatched = response.ok;
    if (!response.ok) dispatchError = `HTTP ${response.status}`;
  } catch (err) {
    dispatchError = err instanceof Error ? err.message : String(err || "dispatch_exception");
  }

  await safeLog({
    supabase,
    storeId,
    eventType: "crm_ai_inbound_dispatched",
    payload: {
      conversation_id: conversationId,
      lead_id: leadId,
      channel_id: channelId,
      message_id: messageId,
      last_messageid: lastMessageId,
      last_messageid_at: lastMessageIdAt,
      store_id: storeId,
      dispatched,
      status_code: statusCode,
      error: dispatchError,
      response_body: responseBody,
      webhook_url_host: webhookUrlHost(webhookUrl),
      dedup_check_error: dedupCheckError,
      event: "inbound_message",
      dispatch_attempted_at: new Date().toISOString(),
      reply_context_source: replyContext?.preview_source ?? null,
      reply_target_provider_message_id: replyContext?.target_provider_message_id ?? null,
      enrichment_text_source: messageResolution.textSource,
      enrichment_media_kind: messageResolution.mediaKind,
      enrichment_used_fallback: messageResolution.usedFallback,
      enrichment_error: messageResolution.error,
    },
  });
}

export const __private__ = {
  isAiDispatchMediaType,
  truncateRawInbound,
  webhookUrlHost,
  asRecord,
};
