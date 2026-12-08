import { useCallback, useEffect, useState } from "react";
import { useDisclosure } from "../../../hooks/useDisclosure";
import * as conversationsApi from "../../../services/crm/conversationsApi";
import type { useToast } from "../../../components/ui/ToastProvider";
import type {
  ConversationStatus,
  FilterSnapshot,
  FilterView,
  ProviderFilter,
} from "../../../components/crm/conversationUi";
import { countActiveFilters } from "./conversationRules";

const FILTERS_COLLAPSED_KEY = "crmplus.filters.collapsed";

type Toast = ReturnType<typeof useToast>;

const readFiltersCollapsed = () => {
  try { return localStorage.getItem(FILTERS_COLLAPSED_KEY) === "true"; } catch { return false; }
};

/** Painel de filtros recolhido, lembrado no localStorage. */
const useFiltersCollapsed = () => {
  const [filtersCollapsed, setFiltersCollapsed] = useState(readFiltersCollapsed);
  const toggleFiltersCollapsed = useCallback(() => {
    setFiltersCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(FILTERS_COLLAPSED_KEY, String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  return { filtersCollapsed, toggleFiltersCollapsed };
};

/** Views salvas (US-008): carrega ao montar, aplica e exclui. */
const useSavedFilterViews = (onApply: (saved: Partial<FilterSnapshot>) => void, toast: Toast) => {
  const [filterViews, setFilterViews] = useState<FilterView[]>([]);

  const loadFilterViews = useCallback(async () => {
    try {
      const { data } = await conversationsApi.listFilterViews();
      setFilterViews((data || []) as FilterView[]);
    } catch { /* silent */ }
  }, []);

  const applyFilterView = useCallback((view: FilterView) => {
    onApply(view.filters_json as Partial<FilterSnapshot>);
  }, [onApply]);

  const deleteFilterView = useCallback(async (viewId: string) => {
    try {
      await conversationsApi.deleteFilterView(viewId);
      setFilterViews((prev) => prev.filter((v) => v.id !== viewId));
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Falha ao excluir view.");
    }
  }, [toast]);

  useEffect(() => { void loadFilterViews(); }, [loadFilterViews]);

  return { filterViews, loadFilterViews, applyFilterView, deleteFilterView };
};

/** Modal "Salvar view": nome, compartilhar e gravação do recorte atual. */
const useSaveViewDialog = (snapshot: FilterSnapshot, onSaved: () => Promise<void>, toast: Toast) => {
  const { isOpen: isSaveViewOpen, open: openSaveView, close: closeSaveView } = useDisclosure();
  const [saveViewName, setSaveViewName] = useState("");
  const [saveViewShared, setSaveViewShared] = useState(false);
  const [savingView, setSavingView] = useState(false);
  const { statusFilter, providerFilter, channelFilter, showOnlyUnread } = snapshot;

  const saveFilterView = useCallback(async () => {
    if (!saveViewName.trim()) return;
    setSavingView(true);
    try {
      const { data: { user } } = await conversationsApi.getAuthUser();
      if (!user) { toast.error("Usuário não autenticado."); return; }
      const filters_json: FilterSnapshot = { statusFilter, providerFilter, channelFilter, showOnlyUnread };
      await conversationsApi.insertFilterView({ user_id: user.id, name: saveViewName.trim(), filters_json, is_shared: saveViewShared });
      closeSaveView();
      setSaveViewName("");
      setSaveViewShared(false);
      await onSaved();
      toast.success("View salva.");
    } catch (e: unknown) {
      toast.error((e as Error)?.message || "Falha ao salvar view.");
    } finally {
      setSavingView(false);
    }
  }, [channelFilter, closeSaveView, onSaved, providerFilter, saveViewName, saveViewShared, showOnlyUnread, statusFilter, toast]);

  return {
    isSaveViewOpen, openSaveView, closeSaveView,
    saveViewName, setSaveViewName,
    saveViewShared, setSaveViewShared,
    savingView, saveFilterView,
  };
};

/**
 * Estado dos filtros da lista de conversas: busca, status, provedor, canal,
 * "só não lidas", painel recolhido, folha de filtros do celular e views salvas.
 */
export const useConversationFilters = (toast: Toast) => {
  const [search, setSearch] = useState("");
  const [showOnlyUnread, setShowOnlyUnread] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ConversationStatus>("all");
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>("all");
  const [channelFilter, setChannelFilter] = useState("all");
  const mobileFilters = useDisclosure();
  const collapse = useFiltersCollapsed();
  const snapshot: FilterSnapshot = { statusFilter, providerFilter, channelFilter, showOnlyUnread };

  const applySnapshot = useCallback((f: Partial<FilterSnapshot>) => {
    if (f.statusFilter) setStatusFilter(f.statusFilter as ConversationStatus);
    if (f.providerFilter) setProviderFilter(f.providerFilter as ProviderFilter);
    if (f.channelFilter) setChannelFilter(f.channelFilter as string);
    if (typeof f.showOnlyUnread === "boolean") setShowOnlyUnread(f.showOnlyUnread);
  }, []);

  const clearConversationFilters = useCallback(() => {
    applySnapshot({ statusFilter: "all", providerFilter: "all", channelFilter: "all", showOnlyUnread: false });
  }, [applySnapshot]);

  const { filterViews, loadFilterViews, applyFilterView, deleteFilterView } = useSavedFilterViews(applySnapshot, toast);
  const saveViewDialog = useSaveViewDialog(snapshot, loadFilterViews, toast);

  return {
    search, setSearch,
    showOnlyUnread, setShowOnlyUnread,
    statusFilter, setStatusFilter,
    providerFilter, setProviderFilter,
    channelFilter, setChannelFilter,
    activeFiltersCount: countActiveFilters(snapshot),
    clearConversationFilters,
    ...collapse,
    isMobileFiltersOpen: mobileFilters.isOpen,
    openMobileFilters: mobileFilters.open,
    closeMobileFilters: mobileFilters.close,
    filterViews, applyFilterView, deleteFilterView,
    ...saveViewDialog,
  };
};
