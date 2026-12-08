/// <reference lib="deno.ns" />
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare const EdgeRuntime: {
  waitUntil(promise: Promise<unknown>): void;
};
import {
  corsHeaders,
  createServiceClient,
  getHeaderSecret,
  jsonResponse,
  logCRMEvent,
  parseJsonBody,
  randomProviderMessageId,
  resolveProvider,
  sanitizeText,
} from "../_shared/crm.ts";
import {
  buildUazBaseUrl,
  buildUazDownloadMessageRequest,
  extractInboundMessageId,
  extractInboundPhone,
  extractInboundText,
  extractUazChatId,
  extractUazEvent,
  extractUazGroupInfo,
  extractUazInstanceName,
  extractUazMedia,
  extractUazPayloadData,
  extractUazReaction,
  extractUazReply,
  isUazApiEcho,
  isUazDownloadableMedia,
  isUazFromMe,
  isUazMessageUpdateEvent,
  isUazUndecryptableMessage,
  isUazWebhookAuthMatch,
  parseUazDownloadedContent,
  parseUazDownloadedMedia,
  parseUazHttpError,
  resolveInstanceToken,
} from "../_shared/uazapi.ts";
import { dispatchAiInboundIfEligible } from "../_shared/crm_ai_inbound_dispatch.ts";
import { transcribeAudioForAi } from "../_shared/crm_ai_payload.ts";
import {
  applyAiRoutingDecision,
  resolveAiRoutingDecision,
} from "../_shared/crm_ai_routing.ts";
import {
  buildCrmPushNotificationRequest,
  compactNotificationText,
  sendCrmPushNotification,
} from "../_shared/crm_push.ts";
import {
  type ChannelLookupKeys,
  type ChannelRow,
  resolveChannel,
} from "./channel_lookup.ts";
import {
  handleConnectionEvent,
  handleMessageUpdate,
  type WebhookEventArgs,
} from "./status_events.ts";
import { persistProviderMediaToCrmStorage } from "../_shared/crm_media_storage.ts";
import { extractAdContext } from "../_shared/crm_ad_context.ts";
import {
  buildLeadAvatarStoragePath,
  convertLeadAvatarToWebp,
} from "../_shared/uazLeadAvatar.ts";
import {
  drainUazAvatarJobs,
  enqueueUazAvatarJob,
} from "../_shared/uazAvatarJobs.ts";

// Re-exported for the existing Deno test suite that imports it from this module.
export {
  buildCrmPushNotificationRequest,
  buildLeadAvatarStoragePath,
  convertLeadAvatarToWebp,
  sendCrmPushNotification,
};

type UazWebhookBody = Record<string, unknown>;

// ─── Ad source detection (inline — no shared dep needed) ──────────────────────

type AdSource = "meta_ads" | "instagram_ads" | "click_to_whatsapp";
interface AdSourceData {
  source: AdSource;
  sourceId: string | null;
  sourceCampaignTitle: string | null;
}

const readAlias = (rec: Record<string, unknown>, keys: string[]): unknown => {
  for (const k of keys) if (rec[k] !== undefined) return rec[k];
  return undefined;
};

const toText = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  return s || null;
};

function collectNested(
  value: unknown,
  depth = 5,
  seen = new Set<Record<string, unknown>>(),
): Record<string, unknown>[] {
  if (depth < 0) return [];
  const rec = (!value || typeof value !== "object" || Array.isArray(value))
    ? null
    : value as Record<string, unknown>;
  if (!rec || seen.has(rec)) return [];
  seen.add(rec);
  const items: Record<string, unknown>[] = [rec];
  for (const v of Object.values(rec)) {
    if (v && typeof v === "object") {
      items.push(...collectNested(v, depth - 1, seen));
    }
  }
  return items;
}

function detectAdSource(payload: UazWebhookBody): AdSourceData | null {
  const records = collectNested(payload, 7);
  for (const rec of records) {
    const ctx = (!rec.contextInfo || typeof rec.contextInfo !== "object" ||
        Array.isArray(rec.contextInfo))
      ? null
      : rec.contextInfo as Record<string, unknown>;
    if (!ctx) continue;
    const ext =
      (!ctx.externalAdReply || typeof ctx.externalAdReply !== "object" ||
          Array.isArray(ctx.externalAdReply))
        ? null
        : ctx.externalAdReply as Record<string, unknown>;
    const srcType = String(
      readAlias(ext ?? ctx, ["sourceType", "source_type"]) ?? "",
    ).trim().toLowerCase();
    const showAttr = readAlias(ext ?? ctx, [
      "showAdAttribution",
      "show_ad_attribution",
    ]);
    const isAd = srcType === "ad" || showAttr === true ||
      String(showAttr ?? "").toLowerCase() === "true";
    if (!isAd) continue;
    const srcApp = String(
      readAlias(ext ?? ctx, ["sourceApp", "source_app"]) ?? "",
    ).toLowerCase();
    const sourceId = toText(
      readAlias(ext ?? ctx, ["sourceID", "sourceId", "source_id"]),
    );
    const title = toText(readAlias(ext ?? {}, ["title"]));
    let source: AdSource = "instagram_ads";
    if (srcApp.includes("face") || srcApp.includes("fb")) source = "meta_ads";
    else if (srcApp.includes("ctwa")) source = "click_to_whatsapp";
    return { source, sourceId, sourceCampaignTitle: title };
  }
  return null;
}

const asRecord = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
};

const pickFirstText = (...values: unknown[]): string | null => {
  for (const value of values) {
    const normalized = sanitizeText(value);
    if (normalized) return normalized;
  }
  return null;
};

const parseUazTimestamp = (value: unknown): string => {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString();
  }

  const raw = String(value ?? "").trim();
  if (!raw) return new Date().toISOString();

  const numeric = Number(raw);
  if (Number.isFinite(numeric) && numeric > 0) {
    const millis = numeric > 10_000_000_000 ? numeric : numeric * 1000;
    const parsed = new Date(millis);
    if (Number.isFinite(parsed.getTime())) return parsed.toISOString();
  }

  const parsed = new Date(raw);
  if (Number.isFinite(parsed.getTime())) return parsed.toISOString();
  return new Date().toISOString();
};

const isConnectionEvent = (event: string): boolean =>
  event.includes("connection");

const isMessageEvent = (event: string, payload: UazWebhookBody): boolean => {
  if (
    event === "messages" || event === "message" || event === "message.received"
  ) return true;
  if (event.includes("message") && !isUazMessageUpdateEvent(event)) return true;

  const data = extractUazPayloadData(payload);
  return Boolean(
    data.message || data.key || data.remoteJid || data.from || data.to,
  );
};

const formatReactionContent = (
  emoji: string | null,
  fromMe: boolean,
): string | null => {
  if (!emoji) return null;
  return fromMe ? `Você reagiu com ${emoji}` : `Cliente reagiu com ${emoji}`;
};

const resolveLeadName = (
  payload: UazWebhookBody,
  fromMe: boolean,
): string | null => {
  if (fromMe) return null;
  const data = extractUazPayloadData(payload);
  const contact = asRecord(payload.contact);
  const chat = asRecord(payload.chat || data.chat);
  const message = asRecord(data.message);
  return pickFirstText(
    payload.name,
    payload.pushName,
    payload.contact_name,
    data.name,
    data.pushName,
    data.senderName,
    message.senderName,
    chat.name,
    chat.wa_name,
    chat.wa_contactName,
    chat.lead_name,
    chat.lead_fullName,
    contact.name,
  );
};

const resolveTalkId = (payload: UazWebhookBody): string | null => {
  return extractUazChatId(payload);
};

const downloadUazMedia = async (args: {
  channel: Record<string, unknown>;
  messageId: string;
  mediaType: string | null;
}): Promise<
  {
    mediaUrl: string | null;
    mediaType: string | null;
    mediaFilename: string | null;
    content: string | null;
    error: string | null;
  }
> => {
  const empty = {
    mediaUrl: null,
    mediaType: null,
    mediaFilename: null,
    content: null,
  };
  const instanceToken = resolveInstanceToken(args.channel);
  if (!instanceToken) {
    return { ...empty, error: "uaz_instance_token não configurado." };
  }

  let request: { endpoint: string; body: Record<string, unknown> };
  try {
    request = buildUazDownloadMessageRequest({
      messageId: args.messageId,
      mediaType: args.mediaType,
    });
  } catch (error) {
    return {
      ...empty,
      error: error instanceof Error
        ? error.message
        : "Payload inválido para download de mídia UAZAPI.",
    };
  }

  const endpoint = `${
    buildUazBaseUrl(args.channel.uaz_subdomain)
  }${request.endpoint}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      token: instanceToken,
    },
    body: JSON.stringify(request.body),
  });

  const responseText = await response.text();
  let responseBody: unknown = responseText;
  try {
    responseBody = responseText ? JSON.parse(responseText) : {};
  } catch {
    responseBody = responseText;
  }

  if (!response.ok) {
    return {
      ...empty,
      error: parseUazHttpError(
        "uaz_media_download_failed",
        response.status,
        responseText,
      ),
    };
  }

  return {
    ...parseUazDownloadedMedia(responseBody),
    content: parseUazDownloadedContent(responseBody),
    error: null,
  };
};

const recoverUazMediaForMessage = async (args: {
  supabase: ReturnType<typeof createServiceClient>;
  channel: Record<string, unknown>;
  storeId: string;
  conversationId: string;
  leadId: string;
  messageRowId: string;
  providerMessageId: string;
  mediaType: string | null;
  mediaFilename: string | null;
}): Promise<void> => {
  let mediaDownloadError: string | null = null;
  const downloaded = await downloadUazMedia({
    channel: args.channel,
    messageId: args.providerMessageId,
    mediaType: args.mediaType,
  });

  const patch: Record<string, unknown> = {};
  if (downloaded.content) {
    patch.content = downloaded.content;
  }

  if (downloaded.mediaUrl) {
    try {
      const persisted = await persistProviderMediaToCrmStorage({
        supabase: args.supabase,
        storeId: args.storeId,
        conversationId: args.conversationId,
        messageId: args.providerMessageId,
        mediaUrl: downloaded.mediaUrl,
        mediaType: downloaded.mediaType || args.mediaType,
        mediaFilename: downloaded.mediaFilename || args.mediaFilename,
      });
      patch.media_url = persisted.mediaUrl;
      patch.media_type = persisted.mediaType || downloaded.mediaType ||
        args.mediaType;
    } catch (error) {
      mediaDownloadError = [
        error instanceof Error ? error.message : "crm_media_persist_failed",
        "media_storage_pending",
      ].filter(Boolean).join(";");
    }
  } else {
    mediaDownloadError = downloaded.error;
  }

  if (Object.keys(patch).length > 0) {
    await args.supabase
      .from("crm_messages")
      .update(patch)
      .eq("id", args.messageRowId);
  }

  await logCRMEvent({
    supabase: args.supabase,
    storeId: args.storeId,
    eventType: "crm_uaz_media_recovered",
    payload: {
      message_id: args.messageRowId,
      provider_message_id: args.providerMessageId,
      media_url: patch.media_url || null,
      media_type: patch.media_type || args.mediaType,
      media_download_error: mediaDownloadError,
      content_recovered: Boolean(downloaded.content),
    },
    channelId: String(args.channel.id),
    leadId: args.leadId,
    conversationId: args.conversationId,
  });
};

// True when an inbound admin-console message carries a WhatsApp voice note /
// audio (no usable text). Admins may also operate the finance agent by voice.
export const isAdminAudioMessage = (mediaType: string | null): boolean => {
  const normalized = (sanitizeText(mediaType) || "").toLowerCase();
  if (!normalized) return false;
  return (
    ["ptt", "audio", "myaudio", "audiomessage", "audio_message"].includes(
      normalized,
    ) || normalized.includes("audio/")
  );
};

// Transcribes an admin voice note with Groq Whisper turbo so the finance agent
// can read it like text. Fetches the decrypted media URL from uazapi first,
// then hands it to the shared Groq transcription helper (whisper-large-v3-turbo).
// Returns "" on any failure so the caller can fall back gracefully.
const transcribeAdminAudio = async (args: {
  channel: Record<string, unknown>;
  providerMessageId: string;
  mediaType: string | null;
}): Promise<{ text: string; error: string | null }> => {
  const downloaded = await downloadUazMedia({
    channel: args.channel,
    messageId: args.providerMessageId,
    mediaType: args.mediaType,
  });
  if (!downloaded.mediaUrl) {
    return { text: "", error: downloaded.error || "media_url_unavailable" };
  }
  const result = await transcribeAudioForAi({
    mediaUrl: downloaded.mediaUrl,
    mediaType: downloaded.mediaType || args.mediaType,
  });
  return { text: sanitizeText(result.text) || "", error: result.error };
};

// Internal admin-console channels route inbound to the finance agent instead
// of the customer AI pipeline (Bia). Fire-and-forget: the agent replies via
// crm-send-message on its own.
const dispatchAdminAgentInbound = async (args: {
  storeId: string;
  channelId: string;
  conversationId: string;
  leadId: string;
  senderPhone: string;
  messageContent: string;
  providerMessageId: string;
}): Promise<void> => {
  try {
    const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/crm-admin-agent`;
    await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify(args),
    });
  } catch (error) {
    console.warn(
      "[crm-uaz-webhook-receiver] admin agent dispatch failed:",
      error,
    );
  }
};

type SupabaseClient = ReturnType<typeof createServiceClient>;

const ignored = (reason: string): Response =>
  jsonResponse({ success: true, ignored: true, reason }, 202);

// ─── Request gate ─────────────────────────────────────────────────────────────

const openRequest = async (
  req: Request,
): Promise<{ supabase: SupabaseClient; body: UazWebhookBody } | Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  let supabase: SupabaseClient;
  try {
    supabase = createServiceClient();
  } catch (error: unknown) {
    return jsonResponse({
      error: (error instanceof Error && error.message) ||
        "Failed to initialize Supabase.",
    }, 500);
  }

  const body = await parseJsonBody<UazWebhookBody>(req);
  if (!body) return jsonResponse({ error: "Invalid JSON body." }, 400);

  const payloadProvider = sanitizeText(body.provider);
  if (payloadProvider && payloadProvider.toLowerCase() !== "uazapi") {
    return jsonResponse({
      error: "provider legado não suportado. Permitido: uazapi.",
    }, 422);
  }
  return { supabase, body };
};

const readChannelLookupKeys = (
  req: Request,
  body: UazWebhookBody,
): ChannelLookupKeys => {
  const params = new URL(req.url).searchParams;
  return {
    channelId: sanitizeText(
      body.channel_id || body.channelId ||
        params.get("channel_id") || params.get("channelId"),
    ),
    instanceName: extractUazInstanceName(body),
    payloadToken: sanitizeText(body.token),
    storeId: sanitizeText(
      body.store_id || body.storeId ||
        params.get("store_id") || params.get("storeId"),
    ),
  };
};

// Rejects a channel that is not an active uazapi channel, or a request that
// carries neither its webhook secret nor the instance token in the payload.
const authorizeChannel = (
  req: Request,
  channel: ChannelRow,
  payloadToken: string | null,
): Response | null => {
  if (resolveProvider(channel.provider) !== "uazapi") {
    return jsonResponse({ error: "Canal inválido para webhook UAZAPI." }, 422);
  }
  if (!channel.is_active) {
    return jsonResponse({ error: "Canal inativo." }, 409);
  }

  const querySecret = sanitizeText(
    new URL(req.url).searchParams.get("webhook_secret"),
  );
  const authorized = isUazWebhookAuthMatch({
    expectedSecret: sanitizeText(channel.webhook_secret),
    receivedSecret: getHeaderSecret(req) || querySecret,
    instanceToken: resolveInstanceToken(channel),
    payloadToken,
  });
  return authorized
    ? null
    : jsonResponse({ error: "Invalid webhook secret." }, 401);
};

// ─── Inbound message ingestion ────────────────────────────────────────────────

interface InboundMessage {
  fromMe: boolean;
  phone: string;
  groupInfo: ReturnType<typeof extractUazGroupInfo>;
  media: ReturnType<typeof extractUazMedia>;
  reply: ReturnType<typeof extractUazReply>;
  reaction: ReturnType<typeof extractUazReaction>;
  isReaction: boolean;
  content: string | null;
  providerMessageId: string;
  shouldRecoverMedia: boolean;
  talkId: string | null;
  sentAt: string;
}

interface InboundContext extends WebhookEventArgs {
  channelId: string;
  message: InboundMessage;
  leadId: string;
  conversationId: string;
}

const UNDECRYPTABLE_CONTENT =
  "Mensagem não descriptografada pela UAZAPI. Abra o WhatsApp no celular vinculado para visualizá-la.";

const ADMIN_AUDIO_FALLBACK =
  "(Enviei um áudio, mas não foi possível entendê-lo. Peça para eu repetir ou escrever a mensagem.)";

const readSentAt = (body: UazWebhookBody): string => {
  const data = extractUazPayloadData(body);
  const payloadMessage = asRecord(data.message);
  return parseUazTimestamp(
    data.messageTimestamp ||
      data.timestamp ||
      payloadMessage.messageTimestamp ||
      payloadMessage.timestamp ||
      body.timestamp ||
      body.messageTimestamp,
  );
};

const readInboundMessage = (
  body: UazWebhookBody,
  sender: Pick<InboundMessage, "fromMe" | "phone" | "groupInfo">,
): InboundMessage => {
  const { fromMe } = sender;
  const media = extractUazMedia(body);
  const reaction = extractUazReaction(body);
  const isReaction = Boolean(reaction.emoji || reaction.targetMessageId);
  const isUndecryptable = isUazUndecryptableMessage(body);
  return {
    ...sender,
    media,
    reply: extractUazReply(body),
    reaction,
    isReaction,
    content: extractInboundText(body) ||
      formatReactionContent(reaction.emoji, fromMe) ||
      (isUndecryptable ? UNDECRYPTABLE_CONTENT : null),
    providerMessageId: extractInboundMessageId(body) ||
      randomProviderMessageId(fromMe ? "uaz_out" : "uaz_in"),
    shouldRecoverMedia: isUazDownloadableMedia(media, isUndecryptable) &&
      !isReaction,
    talkId: resolveTalkId(body),
    sentAt: readSentAt(body),
  };
};

const ignoreGroupMessage = async (
  { supabase, channel, storeId, event }: WebhookEventArgs,
  groupJid: string | null,
  fromMe: boolean,
): Promise<Response> => {
  await logCRMEvent({
    supabase,
    storeId,
    eventType: "crm_uaz_group_ignored",
    payload: {
      channel_id: channel.id,
      group_jid: groupJid,
      is_admin_console: Boolean(channel.is_admin_console),
      event,
      from_me: fromMe,
    },
    channelId: String(channel.id),
  });
  return ignored("group_message_ignored");
};

const upsertLead = async (
  { supabase, body, channel, storeId }: WebhookEventArgs,
  message: InboundMessage,
): Promise<string | Response> => {
  const { data: leadId, error } = await supabase.rpc("upsert_crm_lead", {
    p_store_id: storeId,
    p_phone: message.phone,
    p_name: resolveLeadName(body, message.fromMe),
    p_contact_id: message.talkId,
    p_entity_id: sanitizeText(body.instance),
    p_channel_id: channel.id,
    p_email: null,
    p_utm_source: null,
    p_utm_campaign: null,
    p_utm_medium: null,
    p_utm_content: null,
    p_utm_term: null,
    p_first_message: message.content,
    p_intent: null,
  });
  if (error) return jsonResponse({ error: error.message }, 500);

  const resolvedLeadId = String(leadId || "").trim();
  if (!resolvedLeadId) {
    return jsonResponse(
      { error: "Falha ao resolver lead para o webhook UAZ." },
      500,
    );
  }
  return resolvedLeadId;
};

const CONVERSATION_COLUMNS = "id, store_id, lead_id, channel_id, talk_id";

type ConversationRow = Record<string, unknown>;

const findConversationByTalkId = async (
  { supabase, channel, storeId }: WebhookEventArgs,
  talkId: string,
): Promise<ConversationRow | null | Response> => {
  const { data, error } = await supabase
    .from("crm_conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("store_id", storeId)
    .eq("channel_id", String(channel.id))
    .eq("talk_id", talkId)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return jsonResponse({ error: error.message }, 500);
  return (data as ConversationRow | null) || null;
};

const findConversationByLead = async (
  { supabase, storeId }: WebhookEventArgs,
  leadId: string,
): Promise<ConversationRow | null | Response> => {
  const { data, error } = await supabase
    .from("crm_conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("store_id", storeId)
    .eq("lead_id", leadId)
    .maybeSingle();
  if (error) return jsonResponse({ error: error.message }, 500);
  return (data as ConversationRow | null) || null;
};

const createConversation = async (
  { supabase, channel }: WebhookEventArgs,
  message: InboundMessage,
  leadId: string,
): Promise<ConversationRow | Response> => {
  const { data, error } = await supabase
    .from("crm_conversations")
    .insert({
      store_id: channel.store_id,
      lead_id: leadId,
      channel_id: channel.id,
      talk_id: message.talkId,
      is_group: false,
      // CURRENT BEHAVIOR: on a 1:1 chat this is the contact name.
      group_name: message.groupInfo.name,
      group_avatar_url: message.groupInfo.avatarUrl,
      status: message.fromMe ? "human_handling" : "open",
      ai_enabled: !message.fromMe,
    })
    .select(CONVERSATION_COLUMNS)
    .single();
  if (error) return jsonResponse({ error: error.message }, 500);
  return data as ConversationRow;
};

// The chat's conversation: by talk_id, else the lead's, else a new one. A
// reused conversation without talk_id gets it backfilled.
const resolveConversation = async (
  args: WebhookEventArgs,
  message: InboundMessage,
  leadId: string,
): Promise<{ conversation: ConversationRow; created: boolean } | Response> => {
  const { talkId } = message;
  let conversation = talkId
    ? await findConversationByTalkId(args, talkId)
    : null;
  if (conversation instanceof Response) return conversation;
  if (!conversation) conversation = await findConversationByLead(args, leadId);
  if (conversation instanceof Response) return conversation;

  if (!conversation) {
    const created = await createConversation(args, message, leadId);
    if (created instanceof Response) return created;
    return { conversation: created, created: true };
  }

  if (talkId && !sanitizeText(conversation.talk_id)) {
    await args.supabase
      .from("crm_conversations")
      .update({ talk_id: talkId })
      .eq("id", conversation.id);
  }
  return { conversation, created: false };
};

const applyChannelToConversation = async (ctx: InboundContext) => {
  await ctx.supabase.rpc("crm_apply_channel_to_conversation", {
    p_conversation_id: ctx.conversationId,
    p_channel_id: ctx.channel.id,
    p_changed_by: null,
    p_reason: ctx.message.fromMe
      ? "crm_uaz_webhook_from_me"
      : "crm_uaz_webhook",
  });
};

const logBackgroundFailure = (what: string) => (error: unknown) => {
  console.error(
    `[crm-uaz-webhook-receiver] ${what} failed:`,
    error instanceof Error ? error.message : String(error),
  );
};

// Avatar sync never blocks the webhook: enqueue a job and drain a few in the
// background.
const scheduleAvatarSync = async (ctx: InboundContext, talkId: string) => {
  const { supabase } = ctx;
  try {
    await enqueueUazAvatarJob({
      supabase,
      storeId: ctx.storeId,
      leadId: ctx.leadId,
      channelId: ctx.channelId,
      conversationId: ctx.conversationId,
      talkId,
    });
  } catch (error) {
    logBackgroundFailure("avatar enqueue")(error);
  }
  EdgeRuntime.waitUntil(drainUazAvatarJobs({ supabase, limit: 3 }).catch(
    logBackgroundFailure("avatar drain"),
  ));
};

const eventOrigin = (message: InboundMessage) =>
  message.isReaction ? "reaction" : "direct";

const logDeduped = async (ctx: InboundContext) => {
  await logCRMEvent({
    supabase: ctx.supabase,
    storeId: ctx.storeId,
    eventType: "crm_uaz_deduped",
    payload: {
      provider_message_id: ctx.message.providerMessageId,
      lead_id: ctx.leadId,
      conversation_id: ctx.conversationId,
      media_downloaded: false,
      media_download_error: null,
    },
    channelId: ctx.channelId,
    leadId: ctx.leadId,
    conversationId: ctx.conversationId,
  });
};

// Inserts the message row. A redelivery (unique violation on the provider id)
// answers with the row already stored instead.
const insertInboundMessage = async (
  ctx: InboundContext,
): Promise<{ messageId: unknown } | Response> => {
  const { supabase, body, channel, message } = ctx;
  const { data: inserted, error } = await supabase
    .from("crm_messages")
    .insert({
      conversation_id: ctx.conversationId,
      lead_id: ctx.leadId,
      store_id: channel.store_id,
      channel_id: channel.id,
      direction: message.fromMe ? "outbound" : "inbound",
      sender_type: message.fromMe ? "human" : "customer",
      content: message.content,
      // The provider URL is never stored: recoverUazMediaForMessage persists
      // the media in the background and fills media_url.
      media_url: null,
      media_type: message.media.mediaType,
      external_id: message.providerMessageId,
      provider_message_id: message.providerMessageId,
      reply_to_provider_message_id: message.reply.targetMessageId,
      reply_preview_text: message.reply.previewText,
      reaction_target_provider_message_id: message.reaction.targetMessageId,
      reaction_emoji: message.reaction.emoji,
      status: "sent",
      sent_at: message.sentAt,
      webhook_payload: message.shouldRecoverMedia
        ? { ...body, media_storage_pending: true }
        : body,
      event_origin: eventOrigin(message),
    })
    .select("id")
    .single();

  if (!error) return { messageId: inserted.id };
  if (String(error.code) !== "23505") {
    return jsonResponse({ error: error.message }, 500);
  }

  const { data: duplicated } = await supabase
    .from("crm_messages")
    .select("id")
    .eq("channel_id", ctx.channelId)
    .eq("provider_message_id", message.providerMessageId)
    .maybeSingle();
  await logDeduped(ctx);
  return jsonResponse({
    success: true,
    deduped: true,
    messageId: duplicated?.id || null,
    conversationId: ctx.conversationId,
    leadId: ctx.leadId,
  });
};

const scheduleMediaRecovery = (ctx: InboundContext, messageId: unknown) => {
  EdgeRuntime.waitUntil(recoverUazMediaForMessage({
    supabase: ctx.supabase,
    channel: ctx.channel,
    storeId: ctx.storeId,
    conversationId: ctx.conversationId,
    leadId: ctx.leadId,
    messageRowId: String(messageId),
    providerMessageId: ctx.message.providerMessageId,
    mediaType: ctx.message.media.mediaType,
    mediaFilename: ctx.message.media.mediaFilename,
  }).catch(logBackgroundFailure("media recovery")));
};

// A message typed on the linked phone means a human took over the chat.
const handOverToHuman = async (ctx: InboundContext) => {
  await ctx.supabase
    .from("crm_conversations")
    .update({
      status: "human_handling",
      ai_enabled: false,
      unread_count: 0,
      last_response_at: ctx.message.sentAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ctx.conversationId);
};

// Detect paid-traffic origin from externalAdReply and persist it on the lead
// (first detection only).
const stampAdSource = async (ctx: InboundContext) => {
  const adSource = detectAdSource(ctx.body);
  // Rich creative snapshot (title/body/image/source_url + parsed product hint)
  // so the AI agent can recognize the campaign image and greet about the
  // exact device clicked.
  const adContext = extractAdContext(ctx.body);
  if (!adSource && !adContext) return;
  await ctx.supabase
    .from("crm_leads")
    .update({
      source: adSource?.source ?? adContext?.source ?? null,
      source_campaign_id: adSource?.sourceId ?? adContext?.campaign_id ?? null,
      source_campaign_title: adSource?.sourceCampaignTitle ??
        adContext?.campaign_title ?? null,
      source_ad_context: adContext,
    })
    .eq("id", ctx.leadId)
    .is("source", null); // only set on first detection
};

const logMessageStored = async (ctx: InboundContext, messageId: unknown) => {
  const { message } = ctx;
  await logCRMEvent({
    supabase: ctx.supabase,
    storeId: ctx.storeId,
    eventType: message.fromMe
      ? "crm_uaz_outbound_message"
      : "crm_uaz_inbound_message",
    payload: {
      message_id: messageId,
      provider_message_id: message.providerMessageId,
      lead_id: ctx.leadId,
      conversation_id: ctx.conversationId,
      media_url: null,
      media_type: message.media.mediaType,
      media_downloaded: false,
      media_download_error: null,
      event_origin: eventOrigin(message),
      from_me: message.fromMe,
    },
    channelId: ctx.channelId,
    leadId: ctx.leadId,
    conversationId: ctx.conversationId,
  });
};

// Admins can talk to the finance agent by voice: transcribe the audio (Groq
// Whisper turbo) and feed the text to the agent. The transcript is persisted
// on the message row so both the CRM inbox and the agent's conversation
// history reflect what was said.
const resolveAdminMessageContent = async (
  ctx: InboundContext,
  messageId: unknown,
): Promise<string> => {
  const { supabase, message } = ctx;
  const text = message.content || "";
  if (text || !isAdminAudioMessage(message.media.mediaType)) return text;

  const transcription = await transcribeAdminAudio({
    channel: ctx.channel,
    providerMessageId: message.providerMessageId,
    mediaType: message.media.mediaType,
  });
  if (transcription.text) {
    await supabase
      .from("crm_messages")
      .update({ content: transcription.text })
      .eq("id", String(messageId));
  }
  await logCRMEvent({
    supabase,
    storeId: ctx.storeId,
    eventType: "crm_admin_agent_audio_transcribed",
    payload: {
      provider_message_id: message.providerMessageId,
      media_type: message.media.mediaType,
      transcribed: Boolean(transcription.text),
      chars: transcription.text.length,
      error: transcription.error,
    },
    channelId: ctx.channelId,
    leadId: ctx.leadId,
    conversationId: ctx.conversationId,
  });
  // Graceful degradation: still reply so the admin knows the audio arrived
  // but could not be understood.
  return transcription.text || ADMIN_AUDIO_FALLBACK;
};

const routeToAdminAgent = async (ctx: InboundContext, messageId: unknown) => {
  // The admin console is always AI-driven: mark the conversation ai_handling so
  // the agent's reply (crm-send-message senderType "ai_inbound") passes its
  // "human_assumed" guard, which requires status=ai_handling & ai_enabled.
  await ctx.supabase
    .from("crm_conversations")
    .update({
      status: "ai_handling",
      ai_enabled: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ctx.conversationId);

  const messageContent = await resolveAdminMessageContent(ctx, messageId);
  await dispatchAdminAgentInbound({
    storeId: ctx.storeId,
    channelId: ctx.channelId,
    conversationId: ctx.conversationId,
    leadId: ctx.leadId,
    senderPhone: ctx.message.phone,
    messageContent,
    providerMessageId: ctx.message.providerMessageId,
  });
};

const routeToCustomerAi = async (ctx: InboundContext, messageId: unknown) => {
  const { supabase, storeId, channelId, conversationId, leadId, message } = ctx;
  const decision = await resolveAiRoutingDecision({
    supabase,
    storeId,
    channelId,
    conversationId,
    leadId,
  });

  if (decision.reason !== "existing_ai_handling") {
    await applyAiRoutingDecision({
      storeId,
      supabase,
      decision,
      conversationId,
      leadId,
      channelId,
    });
  }

  if (decision.target !== "ai") return;
  await dispatchAiInboundIfEligible({
    supabase,
    conversationId,
    storeId,
    channelId,
    leadId,
    messageId: String(messageId),
    content: message.content || "",
    mediaUrl: null,
    mediaType: message.media.mediaType,
    rawInbound: ctx.body,
    chatid: message.talkId || message.phone,
    phone: message.phone,
    providerMessageId: message.providerMessageId,
    messageAt: message.sentAt,
    isFromMe: false,
    senderType: "customer",
    eventOrigin: "direct",
    replyToProviderMessageId: message.reply.targetMessageId,
    replyPreviewText: message.reply.previewText,
  });
};

// A customer message goes to the finance agent on the admin console, else
// through the store's AI-vs-human routing.
const routeAfterInbound = async (ctx: InboundContext, messageId: unknown) => {
  if (ctx.message.fromMe || ctx.message.isReaction) return;
  if (ctx.channel.is_admin_console) {
    await routeToAdminAgent(ctx, messageId);
  } else {
    await routeToCustomerAi(ctx, messageId);
  }
};

const notifyInbox = async (ctx: InboundContext, isNewLead: boolean) => {
  const { message } = ctx;
  if (message.fromMe || ctx.channel.is_admin_console) return;

  const displayName = message.groupInfo.name ||
    resolveLeadName(ctx.body, message.fromMe) || message.phone;
  const messagePreview = compactNotificationText(
    message.content,
    message.media.mediaType ? "Nova mídia recebida." : "Nova mensagem recebida.",
  );
  await sendCrmPushNotification({
    topic: "crm_inbox",
    title: "Nova mensagem CRM",
    body: `${displayName}: ${messagePreview}`,
    conversationId: ctx.conversationId,
    leadId: ctx.leadId,
  });

  if (!isNewLead) return;
  await sendCrmPushNotification({
    topic: "new_lead",
    title: "Novo lead no CRM",
    body: compactNotificationText(
      `${displayName}: ${messagePreview}`,
      "Novo lead recebido.",
    ),
    conversationId: ctx.conversationId,
    leadId: ctx.leadId,
  });
};

const runAfterStoreSteps = async (
  ctx: InboundContext,
  messageId: unknown,
  createdConversation: boolean,
) => {
  const { message } = ctx;
  if (message.shouldRecoverMedia) scheduleMediaRecovery(ctx, messageId);
  if (!message.isReaction) {
    await (message.fromMe ? handOverToHuman(ctx) : stampAdSource(ctx));
  }
  await logMessageStored(ctx, messageId);
  await routeAfterInbound(ctx, messageId);
  // Only a conversation the customer opened counts as a new lead.
  await notifyInbox(ctx, createdConversation && !message.fromMe);
};

const ingestMessage = async (
  args: WebhookEventArgs,
  message: InboundMessage,
): Promise<Response> => {
  const leadId = await upsertLead(args, message);
  if (leadId instanceof Response) return leadId;
  const resolved = await resolveConversation(args, message, leadId);
  if (resolved instanceof Response) return resolved;

  const ctx: InboundContext = {
    ...args,
    channelId: String(args.channel.id),
    message,
    leadId,
    conversationId: String(resolved.conversation.id),
  };
  await applyChannelToConversation(ctx);
  if (message.talkId) await scheduleAvatarSync(ctx, message.talkId);

  const inserted = await insertInboundMessage(ctx);
  if (inserted instanceof Response) return inserted;
  await runAfterStoreSteps(ctx, inserted.messageId, resolved.created);

  return jsonResponse({
    success: true,
    deduped: false,
    messageId: inserted.messageId,
    conversationId: ctx.conversationId,
    leadId,
    direction: message.fromMe ? "outbound" : "inbound",
  });
};

const handleIncomingMessage = async (
  args: WebhookEventArgs,
): Promise<Response> => {
  const { body } = args;
  const fromMe = isUazFromMe(body);
  const groupInfo = extractUazGroupInfo(body);
  // Block WhatsApp group chats (@g.us) entirely. The CRM is 1:1 — customer
  // service and the admin finance console — and neither AI pipeline should
  // read or reply inside a group. Group inbound was landing on the admin
  // console, failing sender authorization, and looping on failed replies
  // (uazapi 502). Skip here, before any lead/conversation/message is created
  // or any AI is dispatched.
  if (groupInfo.isGroup) {
    return ignoreGroupMessage(args, groupInfo.groupJid, fromMe);
  }
  const phone = extractInboundPhone(body);
  if (!phone) return ignored("phone_not_found");
  const message = readInboundMessage(body, { fromMe, phone, groupInfo });
  return ingestMessage(args, message);
};

const handleWebhookEvent = (
  args: WebhookEventArgs,
): Response | Promise<Response> => {
  const { body, event } = args;
  if (isConnectionEvent(event)) return handleConnectionEvent(args);
  if (isUazMessageUpdateEvent(event)) return handleMessageUpdate(args);
  if (isUazApiEcho(body)) return ignored("echo_from_api");
  if (!isMessageEvent(event, body)) {
    return ignored(`event_not_handled:${event || "unknown"}`);
  }
  return handleIncomingMessage(args);
};

const findAuthorizedChannel = async (
  req: Request,
  supabase: SupabaseClient,
  body: UazWebhookBody,
): Promise<ChannelRow | Response> => {
  const lookupKeys = readChannelLookupKeys(req, body);
  const channel = await resolveChannel(supabase, lookupKeys);
  if (channel instanceof Response) return channel;
  if (!channel) {
    return jsonResponse({
      error:
        "Canal UAZAPI não encontrado. Informe channel_id, store_id, instanceName ou token válido.",
    }, 404);
  }
  return authorizeChannel(req, channel, lookupKeys.payloadToken) ?? channel;
};

// ─── Handler ──────────────────────────────────────────────────────────────────

export const handler = async (req: Request) => {
  const opened = await openRequest(req);
  if (opened instanceof Response) return opened;
  const { supabase, body } = opened;

  const channel = await findAuthorizedChannel(req, supabase, body);
  if (channel instanceof Response) return channel;

  return handleWebhookEvent({
    supabase,
    body,
    channel,
    storeId: String(channel.store_id || ""),
    event: extractUazEvent(body),
  });
};

if (import.meta.main) {
  Deno.serve(handler);
}
