// Regras puras do fio de mensagens: ordem cronológica, mescla com as mensagens
// otimistas e agrupamento por dia.

type Timed = { sent_at?: string | null; created_at: string };

// A message's chronological position is its real send time ("hora"), not the
// DB insertion time — inbound webhooks can persist out of order, so sent_at is
// the source of truth, with created_at only as a fallback.
export const messageTimeMs = (message: Timed): number => {
  const time = new Date(message.sent_at || message.created_at).getTime();
  return Number.isNaN(time) ? 0 : time;
};

export const formatThreadDayLabel = (value: string, now: Date = new Date()): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sem data";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
};

/**
 * Mensagens visíveis da conversa: as persistidas mais as otimistas (pendentes)
 * dela que ainda não voltaram do banco, sempre pela hora real de envio, para
 * a mais recente ficar por último, presa ao fim do fio.
 */
export const mergeVisibleMessages = <M extends Timed & { id: string; conversation_id?: string | null }>(
  persisted: M[],
  pending: M[],
  selectedConversationId: string | null,
): M[] => {
  const persistedIds = new Set(persisted.map((message) => message.id));
  const pendingForConversation = selectedConversationId
    ? pending.filter((message) => message.conversation_id === selectedConversationId && !persistedIds.has(message.id))
    : [];
  const merged = pendingForConversation.length > 0 ? [...persisted, ...pendingForConversation] : [...persisted];
  return merged.sort((left, right) => messageTimeMs(left) - messageTimeMs(right));
};

export type ThreadGroup<M> = { label: string; messages: M[] };

/** Agrupa mensagens consecutivas do mesmo dia, pulando as escondidas (ex.: reações). */
export const groupMessagesByDay = <M extends Timed & { id: string }>(
  messages: M[],
  hiddenIds: Set<string>,
  labelFor: (value: string) => string = formatThreadDayLabel,
): ThreadGroup<M>[] => {
  const groups: ThreadGroup<M>[] = [];
  for (const message of messages) {
    if (hiddenIds.has(message.id)) continue;
    const label = labelFor(message.sent_at || message.created_at);
    const lastGroup = groups[groups.length - 1];
    if (lastGroup?.label === label) lastGroup.messages.push(message);
    else groups.push({ label, messages: [message] });
  }
  return groups;
};
