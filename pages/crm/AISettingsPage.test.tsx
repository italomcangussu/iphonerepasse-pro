import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AISettingsPage from "./AISettingsPage";
import { createSupabaseChainMock, type ChainCall } from "../../tests/supabaseChainMock";

const db = createSupabaseChainMock();
const toastErrorMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastConfirmMock = vi.fn();
const toast = { error: toastErrorMock, success: toastSuccessMock, warning: vi.fn(), info: vi.fn(), confirm: toastConfirmMock };

vi.mock("../../services/supabase", () => ({
  supabase: { from: (table: string) => db.from(table) },
}));

vi.mock("../../components/ui/ToastProvider", () => ({
  useToast: () => toast,
}));

vi.mock("../../components/crm/useCRMStore", () => ({
  useCRMStore: () => ({ selectedStoreId: "store-1" }),
}));

vi.mock("../../components/crm/CRMPageFrame", () => ({
  default: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <main><h1>{title}</h1>{children}</main>
  ),
}));

const AGENT = {
  id: "agent-1",
  store_id: "store-1",
  name: "Bia",
  model: "gpt-4.1-mini",
  system_prompt: "Seja gentil",
  is_active: true,
  behavior_modes: ["auto_response"],
  auto_send_response: false,
  channel_ids: ["ch-1"],
  total_invocations: 3,
  total_successes: 3,
  total_failures: 0,
};

const isWrite = (call: ChainCall) => call.ops.some(([m]) => m === "insert" || m === "update" || m === "delete");

const resolver = (agents: unknown[]) => (call: ChainCall) => {
  if (isWrite(call)) {
    if (call.ops[0][0] === "insert") return { data: { ...AGENT, id: "agent-new", name: "Novo" }, error: null };
    return { data: null, error: null };
  }
  if (call.table === "crm_ai_agent_configs") return { data: agents, error: null };
  if (call.table === "crm_channels") return { data: [{ id: "ch-1", name: "WhatsApp", provider: "uazapi", ai_resume_webhook_url: "https://n8n" }], error: null };
  if (call.table === "crm_ai_agent_invocations") return { data: [], error: null };
  return { data: null, error: null };
};

describe("AISettingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.reset();
    db.setResolver(resolver([AGENT]));
  });

  it("carrega agentes, canais ativos e invocações da loja com as mesmas consultas", async () => {
    render(<AISettingsPage />);

    await waitFor(() => expect(screen.getByDisplayValue("Bia")).toBeInTheDocument());
    expect(db.callsTo("crm_ai_agent_configs")[0].ops).toEqual([
      ["select", ["*"]],
      ["eq", ["store_id", "store-1"]],
      ["order", ["created_at", { ascending: false }]],
    ]);
    expect(db.callsTo("crm_channels")[0].ops).toEqual([
      ["select", ["id,name,provider,ai_resume_webhook_url"]],
      ["eq", ["store_id", "store-1"]],
      ["eq", ["is_active", true]],
      ["order", ["name", { ascending: true }]],
    ]);
    expect(db.callsTo("crm_ai_agent_invocations")[0].ops).toEqual([
      ["select", ["id,agent_config_id,source,status,routing_reason,metadata,created_at"]],
      ["eq", ["store_id", "store-1"]],
      ["order", ["created_at", { ascending: false }]],
      ["limit", [40]],
    ]);
  });

  it("salva agente existente com payload aparado e padrão de modelo", async () => {
    render(<AISettingsPage />);
    await waitFor(() => expect(screen.getByDisplayValue("Bia")).toBeInTheDocument());

    fireEvent.change(screen.getByDisplayValue("Bia"), { target: { value: "  Bia 2  " } });
    fireEvent.change(screen.getByDisplayValue("gpt-4.1-mini"), { target: { value: "   " } });
    fireEvent.change(screen.getByDisplayValue("Seja gentil"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Agente IA salvo."));
    const update = db.callsTo("crm_ai_agent_configs").find((c) => c.ops[0][0] === "update");
    expect(update?.ops).toEqual([
      ["update", [{
        store_id: "store-1",
        name: "Bia 2",
        model: "gpt-4.1-mini",
        system_prompt: null,
        is_active: true,
        behavior_modes: ["auto_response"],
        auto_send_response: false,
        channel_ids: ["ch-1"],
      }]],
      ["eq", ["id", "agent-1"]],
    ]);
  });

  it("cria agente novo com insert().select('*').single()", async () => {
    db.setResolver(resolver([]));
    render(<AISettingsPage />);
    await waitFor(() => expect(screen.getByText("Nenhum agente configurado.")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Agente IA salvo."));
    const insert = db.callsTo("crm_ai_agent_configs").find((c) => c.ops[0][0] === "insert");
    expect(insert?.ops.map(([m]) => m)).toEqual(["insert", "select", "single"]);
    expect(insert?.ops[1]).toEqual(["select", ["*"]]);
    expect(insert?.ops[0][1]).toEqual([{
      store_id: "store-1",
      name: "Agente CRM",
      model: "gpt-4.1-mini",
      system_prompt: null,
      is_active: false,
      behavior_modes: ["auto_response", "lead_qualification", "sentiment_analysis"],
      auto_send_response: true,
      channel_ids: [],
    }]);
  });

  it("erro ao salvar mostra a mensagem do banco", async () => {
    render(<AISettingsPage />);
    await waitFor(() => expect(screen.getByDisplayValue("Bia")).toBeInTheDocument());
    db.setResolver((call) => isWrite(call) ? { data: null, error: { message: "sem permissão" } } : resolver([AGENT])(call));

    fireEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("sem permissão"));
  });

  it("exclui agente depois de confirmar", async () => {
    toastConfirmMock.mockResolvedValue(true);
    render(<AISettingsPage />);
    await waitFor(() => expect(screen.getByDisplayValue("Bia")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Excluir/ }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Agente IA excluído."));
    const del = db.callsTo("crm_ai_agent_configs").find((c) => c.ops[0][0] === "delete");
    expect(del?.ops).toEqual([["delete", []], ["eq", ["id", "agent-1"]]]);
  });
});
