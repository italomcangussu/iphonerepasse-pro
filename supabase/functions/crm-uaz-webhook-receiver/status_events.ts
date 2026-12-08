// Non-message UAZAPI events: instance connection changes and updates to a
// message we already stored (delivery/read receipt, edit, delete for everyone).

import {
  createServiceClient,
  jsonResponse,
  logCRMEvent,
} from "../_shared/crm.ts";
import {
  extractInboundMessageId,
  extractUazEditedText,
  extractUazMessageStatus,
  isUazDeletedMessageUpdate,
  parseUazConnectionStatus,
  parseUazProviderMessageId,
} from "../_shared/uazapi.ts";
import type { ChannelRow } from "./channel_lookup.ts";

type SupabaseClient = ReturnType<typeof createServiceClient>;
type UazWebhookBody = Record<string, unknown>;

export interface WebhookEventArgs {
  supabase: SupabaseClient;
  body: UazWebhookBody;
  channel: ChannelRow;
  storeId: string;
  event: string;
}

export const handleConnectionEvent = async (
  { supabase, body, channel, storeId, event }: WebhookEventArgs,
): Promise<Response> => {
  const connectionStatus = parseUazConnectionStatus(body);
  await supabase
    .from("crm_channels")
    .update({
      uaz_connection_status: connectionStatus,
      uaz_last_status: body,
      uaz_last_status_at: new Date().toISOString(),
    })
    .eq("id", String(channel.id));

  await logCRMEvent({
    supabase,
    storeId,
    eventType: "crm_uaz_connection_event",
    payload: {
      channel_id: channel.id,
      event,
      connection_status: connectionStatus,
    },
    channelId: String(channel.id),
  });

  return jsonResponse({
    success: true,
    handled: "connection",
    status: connectionStatus,
  });
};

export type MessageUpdateOperation = "status" | "edited" | "deleted";

export interface StoredMessageTimestamps {
  delivered_at?: unknown;
  read_at?: unknown;
}

export interface MessageUpdatePatch {
  patch: Record<string, unknown>;
  operation: MessageUpdateOperation;
  status: string | null;
}

const statusTimestamps = (
  status: string,
  message: StoredMessageTimestamps,
  nowIso: string,
): Record<string, unknown> => {
  const stamps: Record<string, unknown> = {};
  if (status === "delivered" && !message.delivered_at) {
    stamps.delivered_at = nowIso;
  }
  if (status === "read") {
    if (!message.delivered_at) stamps.delivered_at = nowIso;
    if (!message.read_at) stamps.read_at = nowIso;
  }
  return stamps;
};

// What a messages_update webhook writes on the stored row. A delete wins over
// an edit, which wins over a status change; the raw payload is always kept.
export const buildMessageUpdatePatch = (
  body: UazWebhookBody,
  message: StoredMessageTimestamps,
  nowIso: string,
): MessageUpdatePatch => {
  const status = extractUazMessageStatus(body);
  const editedText = extractUazEditedText(body);
  const patch: Record<string, unknown> = { webhook_payload: body };

  if (isUazDeletedMessageUpdate(body)) {
    return {
      patch: {
        ...patch,
        content: "[Mensagem apagada para todos]",
        media_url: null,
        media_type: null,
      },
      operation: "deleted",
      status,
    };
  }
  if (editedText) {
    return {
      patch: { ...patch, content: editedText },
      operation: "edited",
      status,
    };
  }
  if (status) {
    return {
      patch: { ...patch, status, ...statusTimestamps(status, message, nowIso) },
      operation: "status",
      status,
    };
  }
  return { patch, operation: "status", status };
};

const ignored = (reason: string): Response =>
  jsonResponse({ success: true, ignored: true, reason }, 202);

export const handleMessageUpdate = async (
  { supabase, body, channel, storeId }: WebhookEventArgs,
): Promise<Response> => {
  const providerMessageId = extractInboundMessageId(body) ||
    parseUazProviderMessageId(body);
  if (!providerMessageId) return ignored("provider_message_id_not_found");

  const { data: message, error: messageError } = await supabase
    .from("crm_messages")
    .select(
      "id, store_id, conversation_id, status, delivered_at, read_at, content",
    )
    .eq("channel_id", String(channel.id))
    .eq("provider_message_id", providerMessageId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (messageError) return jsonResponse({ error: messageError.message }, 500);
  if (!message) return ignored("message_not_found");

  const { patch, operation, status } = buildMessageUpdatePatch(
    body,
    message,
    new Date().toISOString(),
  );

  const { error: updateError } = await supabase
    .from("crm_messages")
    .update(patch)
    .eq("id", message.id);
  if (updateError) return jsonResponse({ error: updateError.message }, 500);

  await logCRMEvent({
    supabase,
    storeId: String(message.store_id || storeId),
    eventType: "crm_uaz_message_update",
    payload: {
      channel_id: channel.id,
      message_id: message.id,
      provider_message_id: providerMessageId,
      operation,
      status,
    },
    channelId: String(channel.id),
    conversationId: String(message.conversation_id || ""),
  });

  return jsonResponse({
    success: true,
    handled: "messages_update",
    operation,
    status,
  });
};
