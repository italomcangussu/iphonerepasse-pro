import { describe, expect, it } from "vitest";
import type { ConversationRow, MessagePreview } from "../../../components/crm/conversationUi";
import {
  applyFilterSnapshot,
  composerPlaceholder,
  conversationRecencyMs,
  countActiveFilters,
  countUnread,
  deriveHandoffState,
  EMPTY_FILTERS,
  filterAndSortConversations,
  mergeMessageSearchResults,
  normalizeConversationRows,
  pickLatestPreviews,
  resolveSelectedConversationId,
  sendBlockedReason,
  uniqueStoreIds,
  type ConversationRawRow,
} from "./conversationRules";

const row = (id: string, overrides: Partial<ConversationRow> = {}): ConversationRow => ({
  id,
  lead_id: `lead-${id}`,
  channel_id: "channel-1",
  status: "open",
  ai_enabled: false,
  unread_count: 0,
  message_count: 1,
  last_message_at: "2026-05-05T10:00:00.000Z",
  store_id: "store-1",
  crm_leads: { id: `lead-${id}`, name: `Lead ${id}`, phone: "+5585999990000", conversation_status: null },
  crm_channels: { id: "channel-1", name: "WhatsApp", provider: "uazapi", ai_resume_webhook_url: null },
  lastMessage: null,
  ...overrides,
});

const preview = (conversationId: string, overrides: Partial<MessagePreview> = {}): MessagePreview => ({
  conversation_id: conversationId,
  content: "oi",
  created_at: "2026-05-05T10:00:00.000Z",
  sent_at: null,
  direction: "inbound",
  status: "sent",
  ...overrides,
});

const pending = (id: string, at: string) =>
  row(id, { last_message_at: at, crm_leads: { id: `lead-${id}`, name: `Lead ${id}`, phone: null, conversation_status: "transferencia_pendente" } });

const filters = { ...EMPTY_FILTERS, search: "" };

describe("normalizeConversationRows", () => {
  it("takes the first relation when PostgREST returns arrays and resets the preview", () => {
    const raw = [{ ...row("a"), crm_leads: [row("a").crm_leads!], crm_channels: null }] as unknown as ConversationRawRow[];
    const [normalized] = normalizeConversationRows(raw);
    expect(normalized.crm_leads?.name).toBe("Lead a");
    expect(normalized.crm_channels).toBeUndefined();
    expect(normalized.lastMessage).toBeNull();
  });
});

describe("pickLatestPreviews", () => {
  it("keeps the latest message per conversation by sent_at, not by row order", () => {
    const previews = pickLatestPreviews([
      preview("a", { content: "inserida por último", created_at: "2026-05-05T12:00:00.000Z", sent_at: "2026-05-05T09:00:00.000Z" }),
      preview("a", { content: "enviada por último", created_at: "2026-05-05T11:00:00.000Z", sent_at: "2026-05-05T11:30:00.000Z" }),
      preview("b", { content: "única" }),
    ]);
    expect(previews.get("a")?.content).toBe("enviada por último");
    expect(previews.get("b")?.content).toBe("única");
  });
});

describe("conversationRecencyMs", () => {
  it("uses the larger of the preview send time and last_message_at, ignoring invalid dates", () => {
    expect(conversationRecencyMs({ last_message_at: "2026-05-05T10:00:00.000Z", lastMessage: preview("a", { sent_at: "2026-05-05T11:00:00.000Z" }) }))
      .toBe(Date.parse("2026-05-05T11:00:00.000Z"));
    expect(conversationRecencyMs({ last_message_at: "2026-05-05T12:00:00.000Z", lastMessage: preview("a") }))
      .toBe(Date.parse("2026-05-05T12:00:00.000Z"));
    expect(conversationRecencyMs({ last_message_at: "lixo", lastMessage: null })).toBe(0);
    expect(conversationRecencyMs({ last_message_at: null })).toBe(0);
  });
});

describe("filterAndSortConversations", () => {
  const list = [
    row("old", { last_message_at: "2026-05-05T08:00:00.000Z" }),
    row("new", { last_message_at: "2026-05-05T12:00:00.000Z", unread_count: 2 }),
    pending("pend", "2026-05-01T00:00:00.000Z"),
    row("ia", { status: "ai_handling", channel_id: "channel-2", crm_channels: { id: "channel-2", name: "Insta", provider: "instagram_official" } }),
  ];

  it("pins transfer-pending conversations on top, then newest first", () => {
    expect(filterAndSortConversations(list, filters).map((c) => c.id)).toEqual(["pend", "new", "ia", "old"]);
  });

  it("does not mutate the input order", () => {
    filterAndSortConversations(list, filters);
    expect(list.map((c) => c.id)).toEqual(["old", "new", "pend", "ia"]);
  });

  it("applies unread, status, provider and channel filters", () => {
    expect(filterAndSortConversations(list, { ...filters, showOnlyUnread: true }).map((c) => c.id)).toEqual(["new"]);
    expect(filterAndSortConversations(list, { ...filters, statusFilter: "ai_handling" }).map((c) => c.id)).toEqual(["ia"]);
    expect(filterAndSortConversations(list, { ...filters, providerFilter: "instagram_official" }).map((c) => c.id)).toEqual(["ia"]);
    expect(filterAndSortConversations(list, { ...filters, channelFilter: "channel-1" }).map((c) => c.id)).toEqual(["pend", "new", "old"]);
  });

  it("searches case-insensitively across lead id, name, phone, channel and preview text", () => {
    const withPreview = [row("x", { lastMessage: preview("x", { content: "Quero um iPhone 15" }) }), row("y")];
    expect(filterAndSortConversations(withPreview, { ...filters, search: "  IPHONE " }).map((c) => c.id)).toEqual(["x"]);
    expect(filterAndSortConversations(withPreview, { ...filters, search: "lead-y" }).map((c) => c.id)).toEqual(["y"]);
    expect(filterAndSortConversations(withPreview, { ...filters, search: "whatsapp" })).toHaveLength(2);
    expect(filterAndSortConversations([row("z")], { ...filters, search: "sem mensagens" }).map((c) => c.id)).toEqual(["z"]);
  });
});

describe("filter counters", () => {
  it("counts unread and active filters", () => {
    expect(countUnread([row("a", { unread_count: 2 }), row("b", { unread_count: 0 }), row("c", { unread_count: 5 })])).toBe(7);
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
    expect(countActiveFilters({ statusFilter: "open", providerFilter: "uazapi", channelFilter: "c", showOnlyUnread: true })).toBe(4);
  });

  it("applies only the fields present in a saved view", () => {
    const current = { statusFilter: "open" as const, providerFilter: "uazapi" as const, channelFilter: "c1", showOnlyUnread: true };
    expect(applyFilterSnapshot(current, { statusFilter: "closed" })).toEqual({ ...current, statusFilter: "closed" });
    expect(applyFilterSnapshot(current, { showOnlyUnread: false, channelFilter: "c2" })).toEqual({ ...current, showOnlyUnread: false, channelFilter: "c2" });
    expect(applyFilterSnapshot(current, {})).toEqual(current);
  });
});

describe("resolveSelectedConversationId", () => {
  const rows = [{ id: "a" }, { id: "b" }];
  it("prefers the route, then the previous selection, then the first row on desktop", () => {
    expect(resolveSelectedConversationId({ rows, routeConversationId: "b", previousId: "a", isMobile: false })).toBe("b");
    expect(resolveSelectedConversationId({ rows, routeConversationId: "gone", previousId: "b", isMobile: false })).toBe("b");
    expect(resolveSelectedConversationId({ rows, previousId: "gone", isMobile: false })).toBe("a");
    expect(resolveSelectedConversationId({ rows: [], previousId: null, isMobile: false })).toBeNull();
  });

  it("keeps the list open on mobile when nothing is selected", () => {
    expect(resolveSelectedConversationId({ rows, previousId: null, isMobile: true })).toBeNull();
    expect(resolveSelectedConversationId({ rows, previousId: "a", isMobile: true })).toBe("a");
  });
});

describe("message search", () => {
  it("dedupes by conversation+message keeping the best rank, sorted and capped at 20", () => {
    const merged = mergeMessageSearchResults([
      { conversation_id: "c1", message_id: "m1", snippet: "fraco", rank: 0.1 },
      { conversation_id: "c1", message_id: "m1", snippet: "forte", rank: 0.9 },
      { conversation_id: "c2", message_id: "m1", snippet: "outra conversa", rank: 0.5 },
    ]);
    expect(merged.map((r) => r.snippet)).toEqual(["forte", "outra conversa"]);

    const many = Array.from({ length: 25 }, (_, index) => ({ conversation_id: "c", message_id: `m${index}`, snippet: "", rank: index }));
    expect(mergeMessageSearchResults(many)).toHaveLength(20);
    expect(mergeMessageSearchResults(many)[0].rank).toBe(24);
  });

  it("lists each store once, ignoring blanks", () => {
    expect(uniqueStoreIds([{ store_id: "s1" }, { store_id: " s1 " }, { store_id: "" }, { store_id: "s2" }])).toEqual(["s1", "s2"]);
  });
});

describe("handoff state (transferencia_pendente × em_atendimento_humano)", () => {
  it("locks the composer for a pending transfer and for the AI", () => {
    const pendingState = deriveHandoffState(pending("p", "2026-05-05T10:00:00.000Z"));
    expect(pendingState).toMatchObject({ transferPending: true, composerLocked: true, ownershipLabel: "IA transferiu para humano" });

    const aiState = deriveHandoffState(row("ia", { ai_enabled: true }));
    expect(aiState).toMatchObject({ isAIHandling: true, transferPending: false, composerLocked: true, ownershipLabel: "IA ativa" });
  });

  it("frees the composer for human and open conversations", () => {
    expect(deriveHandoffState(row("h", { status: "human_handling" }))).toMatchObject({ composerLocked: false, ownershipLabel: "Atendimento humano" });
    expect(deriveHandoffState(row("o"))).toMatchObject({ composerLocked: false, ownershipLabel: "Aberta" });
    expect(deriveHandoffState(null)).toMatchObject({ composerLocked: false, hasAIWebhook: false, ownershipLabel: "Aberta" });
  });

  it("requires an https AI webhook on the channel", () => {
    const withWebhook = row("w", { crm_channels: { id: "c", name: "c", provider: "uazapi", ai_resume_webhook_url: " https://n8n/x " } });
    const withHttp = row("w", { crm_channels: { id: "c", name: "c", provider: "uazapi", ai_resume_webhook_url: "http://n8n/x" } });
    expect(deriveHandoffState(withWebhook).hasAIWebhook).toBe(true);
    expect(deriveHandoffState(withHttp).hasAIWebhook).toBe(false);
  });

  it("explains why sending is blocked", () => {
    expect(sendBlockedReason(pending("p", "2026-05-05T10:00:00.000Z"))).toBe('Clique em "Assumir" para começar a responder este atendimento.');
    expect(sendBlockedReason(row("ia", { status: "ai_handling" }))).toBe('A IA está respondendo. Clique em "Assumir" para enviar mensagens manualmente.');
    expect(sendBlockedReason(row("o"))).toBeNull();
  });

  it("picks the composer placeholder", () => {
    expect(composerPlaceholder(deriveHandoffState(pending("p", "2026-05-05T10:00:00.000Z")), false)).toBe('IA transferiu para humano. Clique em "Assumir" para responder.');
    expect(composerPlaceholder(deriveHandoffState(row("ia", { ai_enabled: true })), true)).toBe("A IA está respondendo. Assuma para enviar manualmente.");
    expect(composerPlaceholder(deriveHandoffState(row("o")), true)).toBe("Legenda opcional...");
    expect(composerPlaceholder(deriveHandoffState(row("o")), false)).toBe("Mensagem rápida...");
  });
});
