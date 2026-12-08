// Regras puras da lista de conversas: normalização das linhas do banco,
// prévia da última mensagem, filtros, ordenação (transferência pendente presa
// no topo), seleção inicial e o estado de atendimento IA ↔ humano.
import {
  getPreviewText,
  hasAIResumeWebhook,
  isAIHandlingConversation,
  isTransferPendingConversation,
  type ConversationRow,
  type ConversationStatus,
  type FilterSnapshot,
  type MessagePreview,
  type ProviderFilter,
} from "../../../components/crm/conversationUi";
import { messageTimeMs } from "./messageRules";

export type ConversationRawRow = Omit<ConversationRow, "crm_leads" | "crm_channels" | "lastMessage"> & {
  crm_leads?: ConversationRow["crm_leads"] | ConversationRow["crm_leads"][] | null;
  crm_channels?: ConversationRow["crm_channels"] | ConversationRow["crm_channels"][] | null;
};

const firstRelation = <T,>(relation: T | T[] | null | undefined): T | undefined =>
  Array.isArray(relation) ? relation[0] : relation || undefined;

/** O PostgREST pode devolver a relação como objeto ou lista; a tela usa sempre objeto. */
export const normalizeConversationRows = (rows: ConversationRawRow[]): ConversationRow[] =>
  rows.map((row) => ({
    ...row,
    crm_leads: firstRelation(row.crm_leads),
    crm_channels: firstRelation(row.crm_channels),
    lastMessage: null,
  }));

/**
 * Última mensagem de cada conversa pela hora real de envio ("hora"), não pela
 * ordem de inserção — webhooks podem gravar fora de ordem.
 */
export const pickLatestPreviews = (messages: MessagePreview[]): Map<string, MessagePreview> => {
  const previews = new Map<string, MessagePreview>();
  messages.forEach((message) => {
    const existing = previews.get(message.conversation_id);
    if (!existing || messageTimeMs(message) > messageTimeMs(existing)) previews.set(message.conversation_id, message);
  });
  return previews;
};

// Recency of a conversation for the list ordering: the latest message's real
// send time, falling back to the conversation's stored last_message_at.
export const conversationRecencyMs = (conversation: { last_message_at: string | null; lastMessage?: MessagePreview | null }): number => {
  const previewMs = conversation.lastMessage ? messageTimeMs(conversation.lastMessage) : 0;
  const lastMs = conversation.last_message_at ? new Date(conversation.last_message_at).getTime() : 0;
  return Math.max(previewMs, Number.isNaN(lastMs) ? 0 : lastMs);
};

export type ConversationFilters = FilterSnapshot & { search: string };

export const EMPTY_FILTERS: FilterSnapshot = { statusFilter: "all", providerFilter: "all", channelFilter: "all", showOnlyUnread: false };

const matchesSearch = (conversation: ConversationRow, query: string): boolean => {
  if (!query) return true;
  const haystack = [
    conversation.lead_id,
    conversation.crm_leads?.name,
    conversation.crm_leads?.phone,
    conversation.crm_channels?.name,
    getPreviewText(conversation.lastMessage),
  ].filter(Boolean).join(" ").toLowerCase();
  return haystack.includes(query);
};

const matchesFilters = (conversation: ConversationRow, filters: FilterSnapshot): boolean => {
  if (filters.showOnlyUnread && Number(conversation.unread_count || 0) <= 0) return false;
  if (filters.statusFilter !== "all" && conversation.status !== filters.statusFilter) return false;
  if (filters.providerFilter !== "all" && conversation.crm_channels?.provider !== filters.providerFilter) return false;
  return filters.channelFilter === "all" || conversation.channel_id === filters.channelFilter;
};

/** Transferência pendente sempre no topo; depois a mais recente primeiro. */
export const compareConversationsForList = (left: ConversationRow, right: ConversationRow): number => {
  const leftPending = isTransferPendingConversation(left) ? 1 : 0;
  const rightPending = isTransferPendingConversation(right) ? 1 : 0;
  if (leftPending !== rightPending) return rightPending - leftPending;
  return conversationRecencyMs(right) - conversationRecencyMs(left);
};

export const filterAndSortConversations = (conversations: ConversationRow[], filters: ConversationFilters): ConversationRow[] => {
  const query = filters.search.trim().toLowerCase();
  return conversations
    .filter((conversation) => matchesFilters(conversation, filters) && matchesSearch(conversation, query))
    .sort(compareConversationsForList);
};

export const countUnread = (conversations: ConversationRow[]): number =>
  conversations.reduce((total, conversation) => total + Number(conversation.unread_count || 0), 0);

export const countActiveFilters = (filters: FilterSnapshot): number =>
  Number(filters.statusFilter !== "all") +
  Number(filters.providerFilter !== "all") +
  Number(filters.channelFilter !== "all") +
  Number(filters.showOnlyUnread);

/** Aplica uma view salva: só os campos presentes nela mudam. */
export const applyFilterSnapshot = (current: FilterSnapshot, saved: Partial<FilterSnapshot>): FilterSnapshot => ({
  statusFilter: saved.statusFilter ? (saved.statusFilter as ConversationStatus) : current.statusFilter,
  providerFilter: saved.providerFilter ? (saved.providerFilter as ProviderFilter) : current.providerFilter,
  channelFilter: saved.channelFilter ? saved.channelFilter : current.channelFilter,
  showOnlyUnread: typeof saved.showOnlyUnread === "boolean" ? saved.showOnlyUnread : current.showOnlyUnread,
});

/**
 * Conversa selecionada depois de recarregar a lista: a da rota (notificação),
 * senão a que já estava aberta, senão nenhuma no celular e a primeira linha
 * (na ordem do banco) no desktop.
 */
export const resolveSelectedConversationId = (input: {
  rows: Array<{ id: string }>;
  routeConversationId?: string;
  previousId: string | null;
  isMobile: boolean;
}): string | null => {
  const { rows, routeConversationId, previousId, isMobile } = input;
  if (routeConversationId && rows.some((row) => row.id === routeConversationId)) return routeConversationId;
  if (previousId && rows.some((row) => row.id === previousId)) return previousId;
  if (isMobile) return null;
  return rows[0]?.id || null;
};

export type MessageSearchResult = { conversation_id: string; message_id: string; snippet: string; rank: number };

/** Junta os resultados das lojas: um por mensagem (o de maior rank), em ordem de rank, no máximo 20. */
export const mergeMessageSearchResults = (rows: MessageSearchResult[]): MessageSearchResult[] => {
  const unique = new Map<string, MessageSearchResult>();
  rows.forEach((row) => {
    const key = `${row.conversation_id}:${row.message_id}`;
    const existing = unique.get(key);
    if (!existing || Number(row.rank || 0) > Number(existing.rank || 0)) unique.set(key, row);
  });
  return Array.from(unique.values()).sort((left, right) => Number(right.rank || 0) - Number(left.rank || 0)).slice(0, 20);
};

export const uniqueStoreIds = (conversations: Array<{ store_id: string | null }>): string[] =>
  Array.from(new Set<string>(conversations.map((conversation) => String(conversation.store_id || "").trim()).filter(Boolean)));

// ── atendimento IA ↔ humano
// `transferencia_pendente`: a IA parou e ninguém assumiu (pisca no topo, compositor travado).
// `em_atendimento_humano`: alguém clicou em "Assumir" (ver assumeConversationAsHuman).

export type HandoffState = {
  isAIHandling: boolean;
  transferPending: boolean;
  /** O compositor fica travado com a IA respondendo E com a transferência pendente; só "Assumir" libera. */
  composerLocked: boolean;
  hasAIWebhook: boolean;
  ownershipLabel: string;
};

const ownershipLabelFor = (conversation: ConversationRow | null, transferPending: boolean, isAIHandling: boolean): string => {
  if (transferPending) return "IA transferiu para humano";
  if (isAIHandling) return "IA ativa";
  return conversation?.status === "human_handling" ? "Atendimento humano" : "Aberta";
};

export const deriveHandoffState = (conversation: ConversationRow | null): HandoffState => {
  const isAIHandling = isAIHandlingConversation(conversation);
  const transferPending = isTransferPendingConversation(conversation);
  return {
    isAIHandling,
    transferPending,
    composerLocked: isAIHandling || transferPending,
    hasAIWebhook: hasAIResumeWebhook(conversation),
    ownershipLabel: ownershipLabelFor(conversation, transferPending, isAIHandling),
  };
};

/** Aviso que barra o envio manual, ou null quando o humano pode responder. */
export const sendBlockedReason = (conversation: ConversationRow): string | null => {
  if (isTransferPendingConversation(conversation)) return 'Clique em "Assumir" para começar a responder este atendimento.';
  if (isAIHandlingConversation(conversation)) return 'A IA está respondendo. Clique em "Assumir" para enviar mensagens manualmente.';
  return null;
};

export const composerPlaceholder = (handoff: HandoffState, hasAttachments: boolean): string => {
  if (handoff.transferPending) return 'IA transferiu para humano. Clique em "Assumir" para responder.';
  if (handoff.isAIHandling) return "A IA está respondendo. Assuma para enviar manualmente.";
  return hasAttachments ? "Legenda opcional..." : "Mensagem rápida...";
};
