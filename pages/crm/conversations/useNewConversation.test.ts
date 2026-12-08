import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CRMChannelRow } from "../../../components/crm/conversationUi";
import { fakeDb } from "./testing/fakeSupabase";
import { useNewConversation } from "./useNewConversation";

vi.mock("../../../services/supabase", async () => ({
  supabase: (await import("./testing/fakeSupabase")).fakeSupabase,
}));

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

const channel = (id: string, provider: string) => ({ id, store_id: "store-1", provider, name: `Canal ${id}`, is_active: true }) as CRMChannelRow;
const instagram = channel("ig", "instagram");
const whatsapp = channel("wa", "uazapi");

const renderNewConversation = (onReady = vi.fn(() => Promise.resolve())) => {
  const channels = [instagram, whatsapp];
  const hook = renderHook(() => useNewConversation({ channels, activeChannels: channels, onReady, toast: toast as never }));
  return { ...hook, onReady };
};

beforeEach(() => {
  fakeDb.reset();
  fakeDb.setRpcResult((name) => (name === "upsert_crm_lead" ? { data: "lead-9", error: null } : { data: null, error: null }));
  fakeDb.respond((query) => (query.ops.some(([name]) => name === "insert") ? { data: { id: "conv-new" }, error: null } : undefined));
  vi.clearAllMocks();
});

describe("useNewConversation", () => {
  it("opens with the UAZAPI channel preselected and an empty form", () => {
    const { result } = renderNewConversation();
    act(() => result.current.openNewConversationModal());
    expect(result.current.isNewConversationOpen).toBe(true);
    expect(result.current.newConversationForm).toEqual({ name: "", phone: "", email: "", channelId: "wa" });
  });

  it("creates the lead and a new open conversation with AI on, then hands it to onReady", async () => {
    const { result, onReady } = renderNewConversation();
    act(() => result.current.openNewConversationModal());
    act(() => result.current.setNewConversationForm((p) => ({ ...p, phone: "(85) 99999-0000" })));

    await act(() => result.current.createNewConversation());

    const leadArgs = fakeDb.rpcCalls()[0].args;
    expect(fakeDb.rpcCalls()[0]).toMatchObject({ name: "upsert_crm_lead", args: { p_store_id: "store-1", p_channel_id: "wa", p_email: null } });
    expect(leadArgs.p_phone).toBeTruthy();
    expect(leadArgs.p_name).toBe(leadArgs.p_phone);
    expect(fakeDb.writes("crm_conversations")[0]).toMatchObject({
      kind: "insert",
      payload: { store_id: "store-1", lead_id: "lead-9", channel_id: "wa", status: "open", ai_enabled: true },
    });
    expect(onReady).toHaveBeenCalledWith("conv-new");
    expect(toast.success).toHaveBeenCalledWith("Conversa criada.");
    expect(result.current.isNewConversationOpen).toBe(false);
  });

  it("refuses an empty phone without touching the database", async () => {
    const { result, onReady } = renderNewConversation();
    act(() => result.current.openNewConversationModal());

    await act(() => result.current.createNewConversation());

    expect(toast.error).toHaveBeenCalledWith("Informe um telefone válido.");
    expect(fakeDb.rpcCalls()).toEqual([]);
    expect(onReady).not.toHaveBeenCalled();
  });
});
