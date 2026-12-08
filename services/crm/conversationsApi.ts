// Acesso a dados da tela de conversas do CRM (crm_conversations, crm_messages,
// crm_leads, crm_filter_views, edge functions crm-* e o canal realtime da lista).
// Funções finas: mesmas consultas e argumentos que a tela fazia. As que terminam
// em dado (sem `{ data, error }`) já lançam o erro do Supabase.
import { supabase } from "../supabase";
import { assertNoError } from "../../utils/supabase";

export type SendMessageBody = Record<string, unknown>;

export type UazMessageActionBody = {
  action: "mark_read" | "presence" | "react" | "edit" | "delete";
  conversationId: string;
  channelId: string;
  messageId?: string;
  payload: Record<string, unknown>;
};

export type MessageSearchRow = { conversation_id: string; message_id: string; snippet: string; rank: number };

const CONVERSATION_COLUMNS =
  "id,lead_id,channel_id,status,ai_enabled,unread_count,message_count,last_message_at,store_id,is_group,group_name,group_avatar_url,crm_leads(id,name,phone,avatar_url,conversation_status,attendance_owner,human_started_at,last_agent_type),crm_channels(id,name,provider,ai_resume_webhook_url)";

const CRM_MEDIA_BUCKET = "crm-media";

// ── canais, usuário e conversas

export const listChannels = () =>
  supabase.from("crm_channels").select("id,store_id,name,provider,is_active").order("name", { ascending: true });

export const fetchUserAccessName = (userId: string) =>
  supabase.from("user_access_roles").select("display_name,email").eq("user_id", userId).maybeSingle();

export const listConversations = () =>
  supabase
    .from("crm_conversations")
    .select(CONVERSATION_COLUMNS)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(160);

export const listLastMessagePreviews = (conversationIds: string[]) =>
  supabase
    .from("crm_messages")
    .select("conversation_id,content,created_at,sent_at,direction,media_url,media_type,status")
    .in("conversation_id", conversationIds)
    .order("created_at", { ascending: false })
    .limit(conversationIds.length * 3);

export const fetchCommerceState = (leadId: string, conversationId: string) =>
  Promise.all([
    supabase
      .from("lead_state")
      .select("commerce_state,tradein_assessment,quote_versions,state_version")
      .eq("lead_id", leadId)
      .maybeSingle(),
    supabase
      .from("ai_turn_events")
      .select("action,outcome,created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

// ── leitura

export const listUnreadInboundMessages = async (conversationId: string) =>
  assertNoError(await supabase
    .from("crm_messages")
    .select("id, provider_message_id, channel_id")
    .eq("conversation_id", conversationId)
    .eq("direction", "inbound")
    .is("read_at", null));

export const markConversationMessagesRead = async (conversationId: string, readAt: string) => {
  const [conversationUpdate, messagesUpdate] = await Promise.all([
    supabase.from("crm_conversations").update({ unread_count: 0, updated_at: readAt }).eq("id", conversationId).gt("unread_count", 0),
    supabase.from("crm_messages").update({ status: "read", read_at: readAt }).eq("conversation_id", conversationId).eq("direction", "inbound").is("read_at", null),
  ]);
  assertNoError(conversationUpdate);
  assertNoError(messagesUpdate);
};

// ── edge functions

export const invokeUazMessageAction = (body: UazMessageActionBody) =>
  supabase.functions.invoke("crm-uaz-message-action", { body });

export const invokeSendMessage = (body: SendMessageBody) =>
  supabase.functions.invoke("crm-send-message", { body });

/** Como invokeSendMessage, mas lança o erro da chamada (o encaminhamento usa assim). */
export const sendMessageOrThrow = async (body: SendMessageBody) =>
  assertNoError(await supabase.functions.invoke("crm-send-message", { body }));

export const deleteConversation = async (conversationId: string) =>
  assertNoError(await supabase.functions.invoke("crm-delete-conversation", { body: { conversationId } }));

export const invokeConversationHandoffToAI = (conversationId: string) =>
  supabase.functions.invoke("crm-conversation-handoff", {
    body: { conversation_id: conversationId, target: "ai", reason: "manual_handoff_to_ai" },
  });

// ── mensagens

export const updateMessage = (messageId: string, patch: Record<string, unknown>) =>
  supabase.from("crm_messages").update(patch).eq("id", messageId);

export const uploadCrmMedia = (path: string, file: File, contentType: string | undefined) =>
  supabase.storage.from(CRM_MEDIA_BUCKET).upload(path, file, { cacheControl: "3600", upsert: false, contentType });

export const getCrmMediaPublicUrl = (path: string) =>
  supabase.storage.from(CRM_MEDIA_BUCKET).getPublicUrl(path);

export const searchStoreMessages = (storeId: string, query: string) =>
  supabase.rpc("search_crm_messages", { p_store_id: storeId, p_query: query, p_limit: 20 });

// ── handoff humano: o lead sai de `transferencia_pendente` para `em_atendimento_humano`

export const assumeConversationAsHuman = async ({ conversationId, leadId }: { conversationId: string; leadId: string }, now: string) => {
  assertNoError(await supabase
    .from("crm_conversations")
    .update({ status: "human_handling", ai_enabled: false, updated_at: now })
    .eq("id", conversationId));
  assertNoError(await supabase
    .from("crm_leads")
    .update({
      conversation_status: "em_atendimento_humano",
      attendance_owner: "humano_loja",
      human_started_at: now,
      last_agent_type: "humano",
      updated_at: now,
    })
    .eq("id", leadId));
};

// ── nova conversa

export type UpsertManualLeadInput = {
  storeId: string;
  phone: string;
  name: string;
  channelId: string;
  email: string | null;
};

export const upsertManualLead = async ({ storeId, phone, name, channelId, email }: UpsertManualLeadInput) =>
  assertNoError(await supabase.rpc("upsert_crm_lead", {
    p_store_id: storeId, p_phone: phone, p_name: name,
    p_contact_id: null, p_entity_id: null, p_channel_id: channelId, p_email: email,
    p_utm_source: "manual_conversation", p_utm_campaign: null, p_utm_medium: null, p_utm_content: null, p_utm_term: null, p_first_message: null, p_intent: null,
  }));

export const findConversationByLead = async (storeId: string, leadId: string) =>
  assertNoError(await supabase.from("crm_conversations").select("id,store_id,lead_id,channel_id").eq("store_id", storeId).eq("lead_id", leadId).maybeSingle());

export type NewConversationRow = {
  store_id: string;
  lead_id: string;
  channel_id: string;
  talk_id: string | null;
  status: "open";
  ai_enabled: true;
};

export const insertConversation = async (row: NewConversationRow) =>
  assertNoError(await supabase.from("crm_conversations").insert(row).select("id,store_id,lead_id,channel_id").single());

export const applyChannelToConversation = (conversationId: string, channelId: string) =>
  supabase.rpc("crm_apply_channel_to_conversation", { p_conversation_id: conversationId, p_channel_id: channelId, p_changed_by: null, p_reason: "manual_conversation" });

// ── views de filtro salvas

export const listFilterViews = () =>
  supabase.from("crm_filter_views").select("id,user_id,name,filters_json,is_shared,created_at").order("created_at", { ascending: false });

export const getAuthUser = () => supabase.auth.getUser();

export const insertFilterView = async (row: { user_id: string; name: string; filters_json: unknown; is_shared: boolean }) =>
  assertNoError(await supabase.from("crm_filter_views").insert(row));

export const deleteFilterView = async (viewId: string) =>
  assertNoError(await supabase.from("crm_filter_views").delete().eq("id", viewId));

// ── realtime da lista

export type ConversationListRealtimeHandlers = {
  onConversationChange: () => void;
  onMessageChange: () => void;
  onLeadAvatarChange: (lead: { id: string; avatar_url: string | null }) => void;
};

/** Assina as mudanças da lista de conversas das lojas do filtro. Devolve a função que cancela. */
export const subscribeConversationList = (storeFilter: string, handlers: ConversationListRealtimeHandlers) => {
  const channel = supabase
    .channel("crm-conversations-list")
    .on("postgres_changes", { event: "*", schema: "public", table: "crm_conversations", filter: storeFilter }, () => {
      handlers.onConversationChange();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "crm_messages", filter: storeFilter }, () => {
      handlers.onMessageChange();
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "crm_leads", filter: storeFilter }, (payload) => {
      const lead = payload.new as { id?: string; avatar_url?: string | null };
      if (!lead.id || !Object.prototype.hasOwnProperty.call(lead, "avatar_url")) return;
      handlers.onLeadAvatarChange({ id: lead.id, avatar_url: lead.avatar_url ?? null });
    })
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
};
