import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConversationsPage from "./ConversationsPage";
import { fakeDb } from "./conversations/testing/fakeSupabase";
import type { ConversationRow } from "../../components/crm/conversationUi";

// Testes de caracterização: fixam o comportamento ATUAL da tela de conversas
// (lista, filtros, seleção, envio, handoff IA ↔ humano, realtime e busca) antes
// de fatiar o componente. Falar com o banco passa pelo fake, que grava as consultas.

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  confirm: vi.fn(),
}));
const routeParams = vi.hoisted(() => ({ conversationId: undefined as string | undefined }));

vi.mock("../../components/ui/ToastProvider", () => ({ useToast: () => toast }));

vi.mock("../../components/crm/CRMPageFrame", () => ({
  default: ({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) => (
    <>
      <div>
        <h1>{title}</h1>
        {actions}
      </div>
      {children}
    </>
  ),
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "user-1", email: "victor@example.com", user_metadata: { display_name: "Victor" } } }),
}));

vi.mock("../../services/supabase", async () => ({
  supabase: (await import("./conversations/testing/fakeSupabase")).fakeSupabase,
}));

vi.mock("react-router-dom", () => ({ useParams: () => routeParams }));

const WEBHOOK = "https://n8n.example.com/webhook/ia";

const conversation = (overrides: Partial<ConversationRow> & { id: string; name: string; at: string }): ConversationRow & { name?: string; at?: string } => {
  const { name, at, ...rest } = overrides;
  return {
    lead_id: `lead-${rest.id}`,
    channel_id: "channel-1",
    status: "open",
    ai_enabled: false,
    unread_count: 0,
    message_count: 1,
    last_message_at: at,
    store_id: "store-1",
    crm_leads: { id: `lead-${rest.id}`, name, phone: `+55859999${rest.id.slice(-4).padStart(4, "0")}`, avatar_url: null, conversation_status: null },
    crm_channels: { id: "channel-1", name: "WhatsApp Geral", provider: "uazapi", ai_resume_webhook_url: null },
    ...rest,
  };
};

// Ordem como o banco devolve (last_message_at desc).
const bruno = conversation({ id: "conv-b", name: "Bruno Recente", at: "2026-05-05T12:00:00.000Z", unread_count: 3 });
const diego = conversation({
  id: "conv-d",
  name: "Diego IA",
  at: "2026-05-05T11:00:00.000Z",
  status: "ai_handling",
  ai_enabled: true,
  crm_channels: { id: "channel-2", name: "Insta Loja", provider: "instagram_official", ai_resume_webhook_url: WEBHOOK },
  channel_id: "channel-2",
});
const ana = conversation({
  id: "conv-a",
  name: "Ana Antiga",
  at: "2026-05-05T10:00:00.000Z",
  crm_channels: { id: "channel-1", name: "WhatsApp Geral", provider: "uazapi", ai_resume_webhook_url: WEBHOOK },
});
const carla = conversation({
  id: "conv-c",
  name: "Carla Pendente",
  at: "2026-05-05T08:00:00.000Z",
  crm_leads: { id: "lead-conv-c", name: "Carla Pendente", phone: "+5585999990003", avatar_url: null, conversation_status: "transferencia_pendente" },
});

const ALL = [bruno, diego, ana, carla];

const setViewport = (mobile: boolean) => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: mobile,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
};

const listNames = () => screen.getAllByRole("button").filter((button) => button.classList.contains("crm-chat-row"))
  .map((button) => button.querySelector("strong")?.textContent);

const header = () => screen.getByTestId("crm-conversation-compact-header");

const renderPage = async (rows: ConversationRow[] = ALL) => {
  fakeDb.setTable("crm_conversations", rows);
  const utils = render(<ConversationsPage />);
  await screen.findAllByText(rows[0] ? String(rows[0].crm_leads?.name) : "Conversas");
  return utils;
};

const selectRow = async (name: string) => {
  const row = screen.getAllByRole("button").find((button) => button.classList.contains("crm-chat-row") && button.textContent?.includes(name));
  if (!row) throw new Error(`row ${name} not found`);
  fireEvent.click(row);
  await waitFor(() => expect(within(header()).getByText(name)).toBeInTheDocument());
};

beforeEach(() => {
  vi.clearAllMocks();
  fakeDb.reset();
  setViewport(false);
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn();
  routeParams.conversationId = undefined;
  toast.confirm.mockResolvedValue(true);
  fakeDb.setTable("crm_channels", [
    { id: "channel-1", store_id: "store-1", name: "WhatsApp Geral", provider: "uazapi", is_active: true },
    { id: "channel-2", store_id: "store-1", name: "Insta Loja", provider: "instagram_official", is_active: true },
  ]);
  fakeDb.setTable("crm_messages", []);
  fakeDb.setTable("lead_state", []);
  fakeDb.setTable("ai_turn_events", []);
  fakeDb.setTable("crm_filter_views", []);
  fakeDb.setTable("user_access_roles", [{ display_name: "Victor", email: "victor@example.com" }]);
});

describe("ConversationsPage — lista e ordenação", () => {
  it("pins transfer-pending conversations on top, then orders by recency", async () => {
    await renderPage();
    expect(listNames()).toEqual(["Carla Pendente", "Bruno Recente", "Diego IA", "Ana Antiga"]);
    expect(within(screen.getAllByRole("button").find((b) => b.textContent?.includes("Carla Pendente"))!).getByText("Transferência pendente")).toBeInTheDocument();
  });

  it("uses the latest message send time (sent_at) over last_message_at for recency", async () => {
    fakeDb.respond((query) => query.table === "crm_messages" && query.ops.some(([name]) => name === "in")
      ? { data: [{ conversation_id: "conv-a", content: "Oi de novo", created_at: "2026-05-05T09:00:00.000Z", sent_at: "2026-05-05T13:00:00.000Z", direction: "inbound", status: "sent" }], error: null }
      : undefined);
    await renderPage();
    expect(listNames()).toEqual(["Carla Pendente", "Ana Antiga", "Bruno Recente", "Diego IA"]);
    expect(screen.getByText("Oi de novo")).toBeInTheDocument();
  });

  it("loads conversations with the same query shape (limit 160, newest first)", async () => {
    await renderPage();
    const read = fakeDb.reads("crm_conversations")[0];
    expect(read.ops).toContainEqual(["order", ["last_message_at", { ascending: false, nullsFirst: false }]]);
    expect(read.ops).toContainEqual(["limit", [160]]);
  });

  it("shows a retry state when the list fails to load and recovers on retry", async () => {
    let fail = true;
    fakeDb.respond((query) => query.table === "crm_conversations" && fail ? { data: null, error: { message: "offline" } } : undefined);
    fakeDb.setTable("crm_conversations", ALL);
    render(<ConversationsPage />);
    expect(await screen.findByText("Não foi possível carregar as conversas")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("offline");
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findAllByText("Bruno Recente")).not.toHaveLength(0);
  });
});

describe("ConversationsPage — filtros", () => {
  it("filters by search text across name and phone", async () => {
    await renderPage();
    fireEvent.change(screen.getByLabelText("Buscar contatos"), { target: { value: "carla" } });
    expect(listNames()).toEqual(["Carla Pendente"]);
    fireEvent.change(screen.getByLabelText("Buscar contatos"), { target: { value: "99990003" } });
    expect(listNames()).toEqual(["Carla Pendente"]);
  });

  it("filters unread only and shows the unread total of the filtered list", async () => {
    await renderPage();
    const unread = screen.getByRole("button", { name: "Não lidas: 3" });
    fireEvent.click(unread);
    expect(listNames()).toEqual(["Bruno Recente"]);
  });

  it("filters by status, provider and channel selects", async () => {
    await renderPage();
    fireEvent.change(screen.getByDisplayValue("Todos os status"), { target: { value: "ai_handling" } });
    expect(listNames()).toEqual(["Diego IA"]);
    fireEvent.change(screen.getByDisplayValue("IA"), { target: { value: "all" } });
    fireEvent.change(screen.getByDisplayValue("Todos os provedores"), { target: { value: "uazapi" } });
    expect(listNames()).toEqual(["Carla Pendente", "Bruno Recente", "Ana Antiga"]);
    fireEvent.change(screen.getByDisplayValue("UAZAPI"), { target: { value: "all" } });
    fireEvent.change(screen.getByDisplayValue("Todos os canais"), { target: { value: "channel-2" } });
    expect(listNames()).toEqual(["Diego IA"]);
  });

  it("applies and deletes saved filter views", async () => {
    fakeDb.setTable("crm_filter_views", [
      { id: "view-1", user_id: "user-1", name: "Só IA", filters_json: { statusFilter: "ai_handling" }, is_shared: false, created_at: "2026-05-01T00:00:00.000Z" },
    ]);
    await renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Só IA" }));
    expect(listNames()).toEqual(["Diego IA"]);
    fireEvent.click(screen.getByRole("button", { name: "Excluir visualização Só IA" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Só IA" })).not.toBeInTheDocument());
    expect(fakeDb.writes("crm_filter_views")).toEqual([{ kind: "delete", payload: undefined, filters: [["eq", ["id", "view-1"]]] }]);
  });

  it("saves the current filters as a view", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Não lidas: 3" }));
    fireEvent.click(screen.getByTitle("Salvar filtros como visualização"));
    fireEvent.change(screen.getByPlaceholderText("Ex: Meta hoje não respondidas"), { target: { value: "  Pendentes  " } });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Salvar view de filtros" })).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("View salva."));
    expect(fakeDb.writes("crm_filter_views")[0]).toMatchObject({
      kind: "insert",
      payload: {
        user_id: "user-1",
        name: "Pendentes",
        filters_json: { statusFilter: "all", providerFilter: "all", channelFilter: "all", showOnlyUnread: true },
        is_shared: false,
      },
    });
  });
});

describe("ConversationsPage — seleção", () => {
  it("on desktop auto-selects the first row in DB order (not the pinned pending one) — CURRENT BEHAVIOR", async () => {
    await renderPage();
    await waitFor(() => expect(within(header()).getByText("Bruno Recente")).toBeInTheDocument());
  });

  it("on mobile starts on the list and opens/closes a thread", async () => {
    setViewport(true);
    await renderPage();
    expect(screen.queryByTestId("crm-conversation-compact-header")).not.toBeInTheDocument();
    await selectRow("Ana Antiga");
    expect(screen.queryByRole("complementary", { name: "Conversas" })).not.toBeInTheDocument();
    fireEvent.click(within(header()).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByTestId("crm-conversation-compact-header")).not.toBeInTheDocument());
    expect(screen.getByRole("complementary", { name: "Conversas" })).toBeInTheDocument();
  });

  it("shows ownership labels and locks the composer for AI and pending transfer", async () => {
    await renderPage();
    await selectRow("Carla Pendente");
    expect(within(header()).getAllByText(/IA transferiu para humano/).length).toBeGreaterThan(0);
    const composer = screen.getByLabelText("Mensagem");
    expect(composer).toBeDisabled();
    expect(composer).toHaveAttribute("placeholder", 'IA transferiu para humano. Clique em "Assumir" para responder.');

    await selectRow("Diego IA");
    expect(within(header()).getAllByText(/IA ativa/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Mensagem")).toBeDisabled();
    expect(screen.getByLabelText("Mensagem")).toHaveAttribute("placeholder", "A IA está respondendo. Assuma para enviar manualmente.");

    await selectRow("Ana Antiga");
    expect(within(header()).getAllByText(/Aberta/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Mensagem")).not.toBeDisabled();
    expect(screen.getByLabelText("Mensagem")).toHaveAttribute("placeholder", "Mensagem rápida...");
  });
});

describe("ConversationsPage — handoff IA ↔ humano", () => {
  it("assumes a pending transfer: conversation goes human_handling and the lead em_atendimento_humano", async () => {
    await renderPage();
    await selectRow("Carla Pendente");
    fireEvent.click(within(header()).getByRole("button", { name: "Assumir" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Atendimento assumido."));

    const [conversationWrite] = fakeDb.writes("crm_conversations");
    expect(conversationWrite).toMatchObject({ kind: "update", payload: { status: "human_handling", ai_enabled: false }, filters: [["eq", ["id", "conv-c"]]] });
    const [leadWrite] = fakeDb.writes("crm_leads");
    expect(leadWrite).toMatchObject({
      kind: "update",
      payload: { conversation_status: "em_atendimento_humano", attendance_owner: "humano_loja", last_agent_type: "humano" },
      filters: [["eq", ["id", "lead-conv-c"]]],
    });
    const payload = leadWrite.payload as { human_started_at: string; updated_at: string };
    expect(payload.human_started_at).toBe(payload.updated_at);
  });

  it("offers assume from the mobile banner and the locked composer too", async () => {
    await renderPage();
    await selectRow("Diego IA");
    expect(screen.getByText("IA em atendimento ativo")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Assumir atendimento da IA" })[0]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Atendimento assumido."));
  });

  it("blocks sending (even by keyboard) while a transfer is pending or the AI is answering", async () => {
    await renderPage();
    await selectRow("Carla Pendente");
    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "oi" } });
    fireEvent.keyDown(screen.getByLabelText("Mensagem"), { key: "Enter" });
    expect(toast.warning).toHaveBeenCalledWith('Clique em "Assumir" para começar a responder este atendimento.');

    await selectRow("Diego IA");
    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "oi" } });
    fireEvent.keyDown(screen.getByLabelText("Mensagem"), { key: "Enter" });
    expect(toast.warning).toHaveBeenCalledWith('A IA está respondendo. Clique em "Assumir" para enviar mensagens manualmente.');
    expect(fakeDb.invokeCalls().filter((call) => call.name === "crm-send-message")).toHaveLength(0);
  });

  it("exposes assume/transfer in the mobile lead options sheet", async () => {
    setViewport(true);
    await renderPage();
    await selectRow("Bruno Recente");
    fireEvent.click(within(header()).getByRole("button", { name: "Opções do lead" }));
    expect(within(await screen.findByRole("dialog")).getByRole("button", { name: /Configurar webhook IA/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar opções" }));
    fireEvent.click(within(header()).getByRole("button", { name: "Voltar" }));

    await selectRow("Ana Antiga");
    fireEvent.click(within(header()).getByRole("button", { name: "Opções do lead" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: /Transferir para IA/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Conversa transferida para IA."));
  });

  it("reports an assume failure", async () => {
    fakeDb.respond((query) => query.table === "crm_leads" && query.ops.some(([name]) => name === "update") ? { data: null, error: { message: "rls" } } : undefined);
    await renderPage();
    await selectRow("Carla Pendente");
    fireEvent.click(within(header()).getByRole("button", { name: "Assumir" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("rls"));
  });

  it("asks to configure the webhook before transferring to AI when the channel has none", async () => {
    await renderPage();
    await selectRow("Bruno Recente");
    fireEvent.click(within(header()).getByRole("button", { name: "Configurar webhook IA" }));
    expect(toast.warning).toHaveBeenCalledWith("Configure o webhook IA HTTPS no canal antes de transferir.");
    expect(fakeDb.invokeCalls().filter((call) => call.name === "crm-conversation-handoff")).toHaveLength(0);
  });

  it("transfers to AI through crm-conversation-handoff", async () => {
    fakeDb.setInvokeResult((name) => Promise.resolve({ data: name === "crm-conversation-handoff" ? { triggerDispatched: false } : { success: true }, error: null }));
    await renderPage();
    await selectRow("Ana Antiga");
    fireEvent.click(within(header()).getByRole("button", { name: "Transferir para IA" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Conversa transferida para IA; verifique o log do disparo."));
    expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-conversation-handoff",
      body: { conversation_id: "conv-a", target: "ai", reason: "manual_handoff_to_ai" },
    });
  });
});

describe("ConversationsPage — envio e leitura", () => {
  it("sends a text message, marks unread as read and reloads", async () => {
    await renderPage();
    const composer = screen.getByLabelText("Mensagem");
    fireEvent.change(composer, { target: { value: "  Olá Bruno  " } });
    fireEvent.keyDown(composer, { key: "Enter" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Mensagem enviada."));
    expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-send-message",
      body: { conversationId: "conv-b", leadId: "lead-conv-b", channelId: "channel-1", content: "Olá Bruno" },
    });
    expect(fakeDb.writes("crm_messages")).toContainEqual(expect.objectContaining({ kind: "update", payload: expect.objectContaining({ status: "read" }) }));
  });

  it("restores the draft and flags the bubble when the send fails", async () => {
    fakeDb.setInvokeResult((name) => Promise.resolve(name === "crm-send-message" ? { data: { error: "provider down" }, error: null } : { data: {}, error: null }));
    await renderPage();
    await selectRow("Ana Antiga");
    const composer = screen.getByLabelText("Mensagem");
    fireEvent.change(composer, { target: { value: "Oi Ana" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    expect(await screen.findByText("Não foi possível enviar. Verifique sua conexão e tente novamente.")).toBeInTheDocument();
    expect(screen.getByLabelText("Mensagem")).toHaveValue("Oi Ana");
  });

  it("does not send on Shift+Enter", async () => {
    await renderPage();
    const composer = screen.getByLabelText("Mensagem");
    fireEvent.change(composer, { target: { value: "linha" } });
    fireEvent.keyDown(composer, { key: "Enter", shiftKey: true });
    expect(fakeDb.invokeCalls().filter((call) => call.name === "crm-send-message")).toHaveLength(0);
  });

  it("marks the selected conversation as read and confirms on the provider", async () => {
    fakeDb.respond((query) => query.table === "crm_messages" && query.ops.some(([name]) => name === "is") && !query.ops.some(([name]) => name === "update")
      ? { data: [{ id: "m1", provider_message_id: "prov-1", channel_id: "channel-1" }, { id: "m2", provider_message_id: "prov-1", channel_id: "channel-1" }], error: null }
      : undefined);
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Marcar conversa como lida" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Conversa marcada como lida."));
    expect(fakeDb.writes("crm_conversations")).toContainEqual(expect.objectContaining({
      kind: "update",
      payload: expect.objectContaining({ unread_count: 0 }),
      filters: [["eq", ["id", "conv-b"]], ["gt", ["unread_count", 0]]],
    }));
    expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-uaz-message-action",
      body: { action: "mark_read", conversationId: "conv-b", channelId: "channel-1", messageId: "prov-1", payload: { ids: ["prov-1"] } },
    });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Marcar conversa como lida" })).not.toBeInTheDocument());
  });
});

describe("ConversationsPage — realtime", () => {
  it("subscribes to conversations, messages and lead avatars for the tenant stores and cleans up", async () => {
    const { unmount } = await renderPage();
    await waitFor(() => expect(fakeDb.subscriptions().filter((s) => s.channel === "crm-conversations-list")).toHaveLength(3));
    const subs = fakeDb.subscriptions().filter((s) => s.channel === "crm-conversations-list");
    expect(subs.map((s) => [s.config.table, s.config.event, s.config.filter])).toEqual([
      ["crm_conversations", "*", "store_id=in.(store-1)"],
      ["crm_messages", "*", "store_id=in.(store-1)"],
      ["crm_leads", "UPDATE", "store_id=in.(store-1)"],
    ]);

    const readsBefore = fakeDb.reads("crm_conversations").length;
    act(() => subs[0].handler({ new: {} }));
    await waitFor(() => expect(fakeDb.reads("crm_conversations").length).toBeGreaterThan(readsBefore));

    act(() => subs[2].handler({ new: { id: "lead-conv-a", avatar_url: "https://cdn.test/ana.png" } }));
    await waitFor(() => expect(document.querySelector('img[src="https://cdn.test/ana.png"]')).not.toBeNull());

    unmount();
    expect(fakeDb.removedChannels()).toContain("crm-conversations-list");
  });

  it("ignores lead updates without an avatar_url field", async () => {
    await renderPage();
    await waitFor(() => expect(fakeDb.subscriptions().some((s) => s.config.table === "crm_leads")).toBe(true));
    const leadSub = fakeDb.subscriptions().find((s) => s.config.table === "crm_leads")!;
    act(() => leadSub.handler({ new: { id: "lead-conv-a", name: "Outra" } }));
    expect(listNames()).toContain("Ana Antiga");
  });
});

describe("ConversationsPage — busca por mensagens", () => {
  it("searches messages per store, dedupes by best rank and opens the result", async () => {
    fakeDb.setRpcResult((name) => name === "search_crm_messages"
      ? {
          data: [
            { conversation_id: "conv-a", message_id: "msg-1", snippet: "quero <mark>iphone</mark> 13", rank: 0.2 },
            { conversation_id: "conv-a", message_id: "msg-1", snippet: "quero <mark>iphone</mark> 13 (melhor)", rank: 0.9 },
          ],
          error: null,
        }
      : { data: null, error: null });
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Mensagens" }));
    fireEvent.change(screen.getByLabelText("Buscar mensagens"), { target: { value: "iphone" } });
    const result = await screen.findByText((_, element) => element?.tagName === "P" && element.textContent === "quero iphone 13 (melhor)");
    expect(within(result).getByText("iphone").tagName).toBe("MARK");
    expect(fakeDb.rpcCalls()).toContainEqual({ name: "search_crm_messages", args: { p_store_id: "store-1", p_query: "iphone", p_limit: 20 } });
    expect(screen.getAllByText("Ana Antiga").length).toBeGreaterThan(0);

    fireEvent.click(result.closest("button")!);
    await waitFor(() => expect(within(header()).getByText("Ana Antiga")).toBeInTheDocument());
    expect(screen.getByLabelText("Buscar mensagens")).toHaveValue("");
  });

  it("asks for at least 3 characters before searching", async () => {
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Mensagens" }));
    fireEvent.change(screen.getByLabelText("Buscar mensagens"), { target: { value: "ip" } });
    expect(screen.getByText("Digite pelo menos 3 caracteres para buscar.")).toBeInTheDocument();
  });
});

describe("ConversationsPage — opções do lead", () => {
  it("deletes the lead after confirmation through crm-delete-conversation", async () => {
    await renderPage();
    fireEvent.click(within(header()).getByRole("button", { name: "Opções do lead" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Excluir lead/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Lead excluído."));
    expect(fakeDb.invokeCalls()).toContainEqual({ name: "crm-delete-conversation", body: { conversationId: "conv-b" } });
  });

  it("does nothing when the deletion is not confirmed", async () => {
    toast.confirm.mockResolvedValue(false);
    await renderPage();
    fireEvent.click(within(header()).getByRole("button", { name: "Opções do lead" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Excluir lead/ }));
    await waitFor(() => expect(toast.confirm).toHaveBeenCalled());
    expect(fakeDb.invokeCalls().filter((call) => call.name === "crm-delete-conversation")).toHaveLength(0);
  });

  it("refreshes the lead from the options menu", async () => {
    await renderPage();
    fireEvent.click(within(header()).getByRole("button", { name: "Opções do lead" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Atualizar/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Lead atualizado."));
  });
});

describe("ConversationsPage — ações da mensagem", () => {
  const sentMessage = {
    id: "msg-1",
    conversation_id: "conv-b",
    direction: "outbound",
    sender_type: "human",
    content: "Texto original",
    created_at: "2026-05-05T12:00:00.000Z",
    sent_at: "2026-05-05T12:00:00.000Z",
    status: "sent",
    provider_message_id: "prov-msg-1",
  };

  const openMessageMenu = async () => {
    await renderPage();
    await screen.findByText("Texto original", { selector: "p, span, div" });
    fireEvent.click(screen.getByRole("button", { name: "Mais ações da mensagem" }));
  };

  beforeEach(() => {
    fakeDb.setTable("crm_messages", [sentMessage]);
  });

  it("edits a message on the provider and in the database", async () => {
    await openMessageMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Editar mensagem/ }));
    fireEvent.change(screen.getByLabelText("Novo texto"), { target: { value: " Texto novo " } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar edição" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Mensagem editada."));
    expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-uaz-message-action",
      body: { action: "edit", conversationId: "conv-b", channelId: "channel-1", messageId: "prov-msg-1", payload: { text: "Texto novo" } },
    });
    expect(fakeDb.writes("crm_messages")).toContainEqual(expect.objectContaining({
      kind: "update",
      payload: expect.objectContaining({ content: "Texto novo" }),
      filters: [["eq", ["id", "msg-1"]]],
    }));
  });

  it("deletes a message for everyone after confirmation", async () => {
    await openMessageMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Apagar para todos/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Mensagem apagada."));
    expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-uaz-message-action",
      body: { action: "delete", conversationId: "conv-b", channelId: "channel-1", messageId: "prov-msg-1", payload: {} },
    });
    expect(fakeDb.writes("crm_messages")).toContainEqual(expect.objectContaining({
      payload: expect.objectContaining({ content: "[Mensagem apagada para todos]", media_url: null, media_type: null }),
    }));
  });

  it("reacts to a message", async () => {
    await openMessageMenu();
    fireEvent.click(screen.getByRole("button", { name: "Reagir com 👍" }));
    await waitFor(() => expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-uaz-message-action",
      body: { action: "react", conversationId: "conv-b", channelId: "channel-1", messageId: "prov-msg-1", payload: { text: "👍" } },
    }));
  });

  it("forwards a message to another conversation", async () => {
    await openMessageMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Encaminhar/ }));
    fireEvent.change(screen.getByDisplayValue("Selecione uma conversa"), { target: { value: "conv-d" } });
    fireEvent.click(screen.getByRole("button", { name: "Encaminhar" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Mensagem encaminhada."));
    expect(fakeDb.invokeCalls()).toContainEqual({
      name: "crm-send-message",
      body: { conversationId: "conv-d", leadId: "lead-conv-d", channelId: "channel-2", content: "Texto original", mediaUrl: undefined, mediaType: undefined },
    });
  });

  it("retries a failed optimistic message", async () => {
    let fail = true;
    fakeDb.setInvokeResult((name) => Promise.resolve(name === "crm-send-message" && fail ? { data: { error: "down" }, error: null } : { data: { success: true }, error: null }));
    await renderPage();
    fireEvent.change(screen.getByLabelText("Mensagem"), { target: { value: "De novo" } });
    fireEvent.keyDown(screen.getByLabelText("Mensagem"), { key: "Enter" });
    fail = false;
    fireEvent.click(await screen.findByRole("button", { name: /Tentar enviar novamente/ }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Mensagem enviada."));
    expect(fakeDb.invokeCalls().filter((call) => call.name === "crm-send-message").map((call) => call.body.content)).toEqual(["De novo", "De novo"]);
  });
});

describe("ConversationsPage — nova conversa", () => {
  it("reuses an existing conversation for the lead", async () => {
    fakeDb.setRpcResult((name) => ({ data: name === "upsert_crm_lead" ? "lead-conv-a" : null, error: null }));
    fakeDb.respond((query) => query.table === "crm_conversations" && query.ops.some(([name]) => name === "maybeSingle")
      ? { data: { id: "conv-a", store_id: "store-1", lead_id: "lead-conv-a", channel_id: "channel-1" }, error: null }
      : undefined);
    await renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Nova conversa" }));
    fireEvent.change(screen.getByLabelText("Telefone"), { target: { value: "(85) 99999-0001" } });
    await user.click(screen.getByRole("button", { name: "Criar conversa" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Conversa localizada."));
    expect(fakeDb.writes("crm_conversations").filter((write) => write.kind === "insert")).toHaveLength(0);
    expect(fakeDb.rpcCalls()).toContainEqual({
      name: "crm_apply_channel_to_conversation",
      args: { p_conversation_id: "conv-a", p_channel_id: "channel-1", p_changed_by: null, p_reason: "manual_conversation" },
    });
  });
});
