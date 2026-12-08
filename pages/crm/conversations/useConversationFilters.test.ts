import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "./testing/fakeSupabase";
import { useConversationFilters } from "./useConversationFilters";

vi.mock("../../../services/supabase", async () => ({
  supabase: (await import("./testing/fakeSupabase")).fakeSupabase,
}));

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

const view = (id: string, filters_json: Record<string, unknown>) => ({
  id, user_id: "user-1", name: `View ${id}`, filters_json, is_shared: false, created_at: "2026-01-01T00:00:00Z",
});

const renderFilters = async () => {
  const hook = renderHook(() => useConversationFilters(toast as never));
  await waitFor(() => expect(fakeDb.reads("crm_filter_views").length).toBeGreaterThan(0));
  return hook;
};

beforeEach(() => {
  fakeDb.reset();
  fakeDb.setTable("crm_filter_views", []);
  localStorage.clear();
  vi.clearAllMocks();
});

describe("useConversationFilters", () => {
  it("counts active filters and clears every one of them", async () => {
    const { result } = await renderFilters();
    act(() => {
      result.current.setStatusFilter("open");
      result.current.setProviderFilter("uazapi");
      result.current.setChannelFilter("c1");
      result.current.setShowOnlyUnread(true);
    });
    expect(result.current.activeFiltersCount).toBe(4);

    act(() => result.current.clearConversationFilters());
    expect(result.current).toMatchObject({ statusFilter: "all", providerFilter: "all", channelFilter: "all", showOnlyUnread: false });
    expect(result.current.activeFiltersCount).toBe(0);
  });

  it("remembers the collapsed filters panel in localStorage", async () => {
    const { result } = await renderFilters();
    expect(result.current.filtersCollapsed).toBe(false);
    act(() => result.current.toggleFiltersCollapsed());
    expect(result.current.filtersCollapsed).toBe(true);
    expect(localStorage.getItem("crmplus.filters.collapsed")).toBe("true");
  });

  it("applies only the fields present in a saved view", async () => {
    fakeDb.setTable("crm_filter_views", [view("v1", { channelFilter: "c2", showOnlyUnread: true })]);
    const { result } = await renderFilters();
    await waitFor(() => expect(result.current.filterViews).toHaveLength(1));
    act(() => result.current.setStatusFilter("open"));

    act(() => result.current.applyFilterView(result.current.filterViews[0]));
    expect(result.current).toMatchObject({ statusFilter: "open", providerFilter: "all", channelFilter: "c2", showOnlyUnread: true });
  });

  it("saves the current filters as a shared view and reloads the list", async () => {
    const { result } = await renderFilters();
    act(() => {
      result.current.setProviderFilter("instagram");
      result.current.setSaveViewName("  Instagram  ");
      result.current.setSaveViewShared(true);
      result.current.openSaveView();
    });
    const readsBefore = fakeDb.reads("crm_filter_views").length;

    await act(() => result.current.saveFilterView());

    expect(fakeDb.writes("crm_filter_views")).toEqual([{
      kind: "insert",
      payload: {
        user_id: "user-1",
        name: "Instagram",
        filters_json: { statusFilter: "all", providerFilter: "instagram", channelFilter: "all", showOnlyUnread: false },
        is_shared: true,
      },
      filters: [],
    }]);
    expect(fakeDb.reads("crm_filter_views").length).toBe(readsBefore + 1);
    expect(result.current).toMatchObject({ isSaveViewOpen: false, saveViewName: "", saveViewShared: false, savingView: false });
    expect(toast.success).toHaveBeenCalledWith("View salva.");
  });

  it("does not save without a name or without a signed-in user", async () => {
    const { result } = await renderFilters();
    await act(() => result.current.saveFilterView());
    expect(fakeDb.writes("crm_filter_views")).toEqual([]);

    fakeDb.setAuthUser(null);
    act(() => result.current.setSaveViewName("Minha view"));
    await act(() => result.current.saveFilterView());
    expect(fakeDb.writes("crm_filter_views")).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith("Usuário não autenticado.");
  });

  it("removes a deleted view from the list, and reports a failed delete", async () => {
    fakeDb.setTable("crm_filter_views", [view("v1", {}), view("v2", {})]);
    const { result } = await renderFilters();
    await waitFor(() => expect(result.current.filterViews).toHaveLength(2));

    await act(() => result.current.deleteFilterView("v1"));
    expect(result.current.filterViews.map((v) => v.id)).toEqual(["v2"]);

    fakeDb.respond((query) => (query.ops.some(([name]) => name === "delete") ? { data: null, error: { message: "sem permissão" } } : undefined));
    await act(() => result.current.deleteFilterView("v2"));
    expect(result.current.filterViews.map((v) => v.id)).toEqual(["v2"]);
    expect(toast.error).toHaveBeenCalledWith("sem permissão");
  });
});
