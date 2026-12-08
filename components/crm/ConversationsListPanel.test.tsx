import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ConversationsListPanel from "./ConversationsListPanel";
import type { ConversationRow, FilterView } from "./conversationUi";

const baseConversation: ConversationRow = {
  id: "conversation-1",
  lead_id: "lead-1",
  channel_id: "channel-1",
  status: "open",
  ai_enabled: false,
  unread_count: 2,
  message_count: 3,
  last_message_at: "2026-06-11T12:13:00.000Z",
  store_id: "store-1",
  crm_leads: { id: "lead-1", name: "Maria Silva", phone: "+5585999990000" },
  crm_channels: { id: "channel-1", name: "Repasse", provider: "uazapi" },
  lastMessage: {
    conversation_id: "conversation-1",
    content: "Pode simular esse iPhone?",
    created_at: "2026-06-11T12:13:00.000Z",
    direction: "inbound",
    status: "sent",
  },
};

const defaultProps = {
  activeFiltersCount: 0,
  applyFilterView: vi.fn(),
  channelFilter: "all",
  channels: [],
  clearConversationFilters: vi.fn(),
  closeMobileFilters: vi.fn(),
  conversationsById: new Map([["conversation-1", baseConversation]]),
  deleteFilterView: vi.fn(),
  filteredConversations: [baseConversation],
  filtersCollapsed: false,
  filterViews: [],
  hasActiveFilters: false,
  handleSelectConversation: vi.fn(),
  isMobileFiltersOpen: false,
  isMobileViewport: false,
  loadError: null,
  loadingConversations: false,
  messageSearchResults: [],
  openMessageSearchResult: vi.fn(),
  openMobileFilters: vi.fn(),
  openSaveView: vi.fn(),
  providerFilter: "all" as const,
  retryLoadConversations: vi.fn(),
  renderSearchSnippet: (snippet: string) => snippet,
  search: "",
  searchingMessages: false,
  searchMode: "leads" as const,
  selectedConversationId: "conversation-1",
  setChannelFilter: vi.fn(),
  setMessageSearchResults: vi.fn(),
  setProviderFilter: vi.fn(),
  setSaveViewName: vi.fn(),
  setSaveViewShared: vi.fn(),
  setSearch: vi.fn(),
  setSearchMode: vi.fn(),
  setShowOnlyUnread: vi.fn(),
  setStatusFilter: vi.fn(),
  startConversation: vi.fn(),
  showOnlyUnread: false,
  statusFilter: "all" as const,
  toggleFiltersCollapsed: vi.fn(),
  unreadTotal: 2,
};

describe("ConversationsListPanel", () => {
  it("renders conversation rows and delegates row selection", () => {
    const handleSelectConversation = vi.fn();

    render(<ConversationsListPanel {...defaultProps} handleSelectConversation={handleSelectConversation} />);

    expect(screen.getByRole('heading', { name: 'Caixa de entrada' })).toBeInTheDocument();
    expect(screen.getByText('1 em atendimento')).toBeInTheDocument();
    expect(screen.getByText("Maria Silva")).toBeInTheDocument();
    expect(screen.getByText("Pode simular esse iPhone?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Maria Silva/i }));

    expect(handleSelectConversation).toHaveBeenCalledWith("conversation-1");
  });

  it("shows the unread total next to the unread filter", () => {
    const { rerender } = render(<ConversationsListPanel {...defaultProps} unreadTotal={12} />);

    expect(screen.getByRole("button", { name: "Não lidas: 12" })).toBeInTheDocument();

    rerender(<ConversationsListPanel {...defaultProps} isMobileViewport unreadTotal={12} />);

    expect(screen.getByRole("button", { name: "Não lidas: 12" })).toBeInTheDocument();
  });

  it("keeps mobile search and filter chips from competing for the same narrow row", () => {
    render(<ConversationsListPanel {...defaultProps} isMobileViewport unreadTotal={242} />);

    const searchModeGroup = screen.getByRole("group", { name: "Tipo de busca" });
    expect(searchModeGroup.parentElement).toHaveClass("flex-col", "sm:flex-row");
    expect(searchModeGroup).toHaveClass("w-full", "sm:w-[148px]");

    const chipRow = screen.getByRole("button", { name: "Todas" }).parentElement;
    expect(chipRow).toHaveClass("flex-nowrap", "overflow-x-auto");
    expect(chipRow).not.toHaveClass("flex-wrap");
    expect(screen.getByRole("button", { name: "Não lidas: 242" })).toHaveClass("whitespace-nowrap");
  });

  it('explains filtered emptiness and clears filters', () => {
    const clearConversationFilters = vi.fn();
    render(
      <ConversationsListPanel
        {...defaultProps}
        filteredConversations={[]}
        search="Maria"
        clearConversationFilters={clearConversationFilters}
      />,
    );

    expect(screen.getByText('Nenhuma conversa corresponde à busca')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(clearConversationFilters).toHaveBeenCalledTimes(1);
  });

  it('offers retry when loading the list fails', () => {
    const retryLoadConversations = vi.fn();
    render(
      <ConversationsListPanel
        {...defaultProps}
        loadError="offline"
        retryLoadConversations={retryLoadConversations}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(retryLoadConversations).toHaveBeenCalledTimes(1);
  });

  it('guides the first conversation when a channel is connected', () => {
    const startConversation = vi.fn();
    render(
      <ConversationsListPanel
        {...defaultProps}
        channels={[{ id: 'channel-1', store_id: 'store-1', name: 'Repasse', provider: 'uazapi', is_active: true }]}
        filteredConversations={[]}
        startConversation={startConversation}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar conversa' }));
    expect(startConversation).toHaveBeenCalledTimes(1);
  });
});

describe("ConversationsListPanel — characterization", () => {
  const view: FilterView = { id: "view-1", user_id: "user-1", name: "Só IA", filters_json: { statusFilter: "ai_handling" }, is_shared: true, created_at: "2026-05-01T00:00:00.000Z" };
  const channels = [{ id: "channel-1", store_id: "store-1", name: "Repasse", provider: "uazapi", is_active: true }];

  it("switches the search mode and clears message results when going back to contacts", () => {
    const setSearchMode = vi.fn();
    const setMessageSearchResults = vi.fn();
    const setSearch = vi.fn();
    render(<ConversationsListPanel {...defaultProps} setSearchMode={setSearchMode} setMessageSearchResults={setMessageSearchResults} setSearch={setSearch} />);

    fireEvent.click(screen.getByRole("button", { name: "Mensagens" }));
    expect(setSearchMode).toHaveBeenLastCalledWith("messages");
    expect(setMessageSearchResults).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Contatos" }));
    expect(setSearchMode).toHaveBeenLastCalledWith("leads");
    expect(setMessageSearchResults).toHaveBeenCalledWith([]);

    fireEvent.change(screen.getByLabelText("Buscar contatos"), { target: { value: "ana" } });
    expect(setSearch).toHaveBeenCalledWith("ana");
  });

  it("renders the message search states and opens a result", () => {
    const openMessageSearchResult = vi.fn();
    const props = { ...defaultProps, searchMode: "messages" as const, openMessageSearchResult };
    const { rerender } = render(<ConversationsListPanel {...props} search="ip" />);
    expect(screen.getByText("Digite pelo menos 3 caracteres para buscar.")).toBeInTheDocument();
    expect(screen.queryByText("Maria Silva")).not.toBeInTheDocument();

    rerender(<ConversationsListPanel {...props} search="iphone" searchingMessages />);
    expect(screen.getByText("Buscando...")).toBeInTheDocument();

    rerender(<ConversationsListPanel {...props} search="iphone" />);
    expect(screen.getByText("Nenhuma mensagem encontrada.")).toBeInTheDocument();

    rerender(
      <ConversationsListPanel
        {...props}
        search="iphone"
        messageSearchResults={[
          { conversation_id: "conversation-1", message_id: "m1", snippet: "quero iphone", rank: 1 },
          { conversation_id: "unknown", message_id: "m2", snippet: "outro", rank: 0.5 },
        ]}
      />,
    );
    expect(screen.getByText("unknown")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Maria Silva").closest("button")!);
    expect(openMessageSearchResult).toHaveBeenCalledWith("conversation-1");
  });

  it("drives the desktop filter selects, the unread toggle and saving a view", () => {
    const setStatusFilter = vi.fn();
    const setProviderFilter = vi.fn();
    const setChannelFilter = vi.fn();
    const setShowOnlyUnread = vi.fn();
    const setSaveViewName = vi.fn();
    const setSaveViewShared = vi.fn();
    const openSaveView = vi.fn();
    render(
      <ConversationsListPanel
        {...defaultProps}
        channels={channels}
        setStatusFilter={setStatusFilter}
        setProviderFilter={setProviderFilter}
        setChannelFilter={setChannelFilter}
        setShowOnlyUnread={setShowOnlyUnread}
        setSaveViewName={setSaveViewName}
        setSaveViewShared={setSaveViewShared}
        openSaveView={openSaveView}
      />,
    );

    fireEvent.change(screen.getByDisplayValue("Todos os status"), { target: { value: "closed" } });
    expect(setStatusFilter).toHaveBeenCalledWith("closed");
    fireEvent.change(screen.getByDisplayValue("Todos os provedores"), { target: { value: "instagram_official" } });
    expect(setProviderFilter).toHaveBeenCalledWith("instagram_official");
    expect(screen.getByRole("option", { name: "Repasse · UAZAPI" })).toBeInTheDocument();
    fireEvent.change(screen.getByDisplayValue("Todos os canais"), { target: { value: "channel-1" } });
    expect(setChannelFilter).toHaveBeenCalledWith("channel-1");

    fireEvent.click(screen.getByRole("button", { name: "Não lidas: 2" }));
    const toggle = setShowOnlyUnread.mock.calls[0][0] as (previous: boolean) => boolean;
    expect(toggle(false)).toBe(true);

    fireEvent.click(screen.getByTitle("Salvar filtros como visualização"));
    expect(setSaveViewName).toHaveBeenCalledWith("");
    expect(setSaveViewShared).toHaveBeenCalledWith(false);
    expect(openSaveView).toHaveBeenCalledTimes(1);
  });

  it("hides the desktop filters when collapsed and toggles them", () => {
    const toggleFiltersCollapsed = vi.fn();
    render(<ConversationsListPanel {...defaultProps} filtersCollapsed toggleFiltersCollapsed={toggleFiltersCollapsed} />);
    expect(screen.queryByDisplayValue("Todos os status")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Mostrar filtros"));
    expect(toggleFiltersCollapsed).toHaveBeenCalledTimes(1);
  });

  it("applies and deletes saved views on desktop", () => {
    const applyFilterView = vi.fn();
    const deleteFilterView = vi.fn();
    render(<ConversationsListPanel {...defaultProps} filterViews={[view]} applyFilterView={applyFilterView} deleteFilterView={deleteFilterView} />);
    fireEvent.click(screen.getByRole("button", { name: /Só IA.*equipe/ }));
    expect(applyFilterView).toHaveBeenCalledWith(view);
    fireEvent.click(screen.getByRole("button", { name: "Excluir visualização Só IA" }));
    expect(deleteFilterView).toHaveBeenCalledWith("view-1");
  });

  it("toggles the mobile quick chips", () => {
    const setStatusFilter = vi.fn();
    const setProviderFilter = vi.fn();
    const clearConversationFilters = vi.fn();
    const openMobileFilters = vi.fn();
    const { rerender } = render(
      <ConversationsListPanel
        {...defaultProps}
        isMobileViewport
        filterViews={[view]}
        setStatusFilter={setStatusFilter}
        setProviderFilter={setProviderFilter}
        clearConversationFilters={clearConversationFilters}
        openMobileFilters={openMobileFilters}
      />,
    );
    expect(screen.queryByRole("button", { name: /Só IA/ })).not.toBeInTheDocument();
    expect(screen.queryByTitle("Ocultar filtros")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Todas" }));
    expect(clearConversationFilters).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Abertas" }));
    expect(setStatusFilter).toHaveBeenLastCalledWith("open");
    fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
    expect(setProviderFilter).toHaveBeenLastCalledWith("uazapi");
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(openMobileFilters).toHaveBeenCalledTimes(1);

    rerender(
      <ConversationsListPanel
        {...defaultProps}
        isMobileViewport
        hasActiveFilters
        activeFiltersCount={2}
        statusFilter="open"
        providerFilter="uazapi"
        setStatusFilter={setStatusFilter}
        setProviderFilter={setProviderFilter}
      />,
    );
    expect(screen.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Filtros" })).toHaveTextContent("Filtros · 2");
    fireEvent.click(screen.getByRole("button", { name: "Abertas" }));
    expect(setStatusFilter).toHaveBeenLastCalledWith("all");
    fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
    expect(setProviderFilter).toHaveBeenLastCalledWith("all");
  });

  it("runs the mobile advanced filters sheet", () => {
    const applyFilterView = vi.fn();
    const closeMobileFilters = vi.fn();
    const clearConversationFilters = vi.fn();
    const openSaveView = vi.fn();
    const setStatusFilter = vi.fn();
    const setShowOnlyUnread = vi.fn();
    render(
      <ConversationsListPanel
        {...defaultProps}
        isMobileViewport
        isMobileFiltersOpen
        activeFiltersCount={1}
        channels={channels}
        filterViews={[view]}
        applyFilterView={applyFilterView}
        closeMobileFilters={closeMobileFilters}
        clearConversationFilters={clearConversationFilters}
        openSaveView={openSaveView}
        setStatusFilter={setStatusFilter}
        setShowOnlyUnread={setShowOnlyUnread}
      />,
    );
    const sheet = screen.getByRole("dialog", { name: "Filtros avançados" });
    expect(within(sheet).getByText("1 filtro ativo")).toBeInTheDocument();

    fireEvent.change(within(sheet).getByLabelText("Status"), { target: { value: "human_handling" } });
    expect(setStatusFilter).toHaveBeenCalledWith("human_handling");
    fireEvent.click(within(sheet).getByRole("button", { name: "Somente não lidas" }));
    expect(setShowOnlyUnread).toHaveBeenCalledTimes(1);

    fireEvent.click(within(sheet).getByRole("button", { name: "Só IA" }));
    expect(applyFilterView).toHaveBeenCalledWith(view);
    expect(closeMobileFilters).toHaveBeenCalledTimes(1);

    fireEvent.click(within(sheet).getByRole("button", { name: "Limpar" }));
    expect(clearConversationFilters).toHaveBeenCalledTimes(1);
    fireEvent.click(within(sheet).getByRole("button", { name: "Aplicar" }));
    expect(closeMobileFilters).toHaveBeenCalledTimes(2);
    fireEvent.click(within(sheet).getByRole("button", { name: /Salvar visualização/ }));
    expect(openSaveView).toHaveBeenCalledTimes(1);
    expect(closeMobileFilters).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getAllByRole("button", { name: "Fechar filtros" })[0]);
    expect(closeMobileFilters).toHaveBeenCalledTimes(4);
  });

  it("pluralizes the active filter count in the mobile sheet", () => {
    render(<ConversationsListPanel {...defaultProps} isMobileViewport isMobileFiltersOpen activeFiltersCount={3} />);
    expect(screen.getByText("3 filtros ativos")).toBeInTheDocument();
  });

  it("shows the loading skeleton and the no-channel empty state", () => {
    const { rerender } = render(<ConversationsListPanel {...defaultProps} loadingConversations />);
    expect(screen.queryByText("Maria Silva")).not.toBeInTheDocument();

    rerender(<ConversationsListPanel {...defaultProps} filteredConversations={[]} />);
    expect(screen.getByText("Sua caixa de entrada está vazia")).toBeInTheDocument();
    expect(screen.getByText("Conecte um canal para começar a atender clientes.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Iniciar conversa" })).not.toBeInTheDocument();
  });

  it("marks the selected row and shows the unread badge", () => {
    render(<ConversationsListPanel {...defaultProps} unreadTotal={7} />);
    expect(screen.getByRole("button", { name: /Maria Silva/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getAllByLabelText("7 mensagens não lidas").length).toBeGreaterThan(0);
  });
});
