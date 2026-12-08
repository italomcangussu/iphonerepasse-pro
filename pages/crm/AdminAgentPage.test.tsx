import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminAgentPage from "./AdminAgentPage";
import { createSupabaseChainMock, type ChainCall } from "../../tests/supabaseChainMock";

const db = createSupabaseChainMock();
const toastErrorMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastConfirmMock = vi.fn();

vi.mock("../../services/supabase", () => ({
  supabase: { from: (table: string) => db.from(table) },
}));

vi.mock("../../components/ui/ToastProvider", () => ({
  useToast: () => ({ error: toastErrorMock, success: toastSuccessMock, info: vi.fn(), confirm: toastConfirmMock }),
}));

vi.mock("../../components/crm/CRMPageFrame", () => ({
  default: ({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) => (
    <main><h1>{title}</h1>{actions}{children}</main>
  ),
}));

const NUMBERS = [{ id: "n1", phone: "+5588999998888", user_id: "u1", label: null, is_active: true, created_at: "2026-07-01T10:00:00.000Z" }];

const readOnly = (call: ChainCall) => {
  if (call.ops.some(([m]) => m === "insert" || m === "update" || m === "delete")) return { data: null, error: null };
  if (call.table === "admin_agent_numbers") return { data: NUMBERS, error: null };
  if (call.table === "user_profiles") return { data: [{ id: "u1", role: "admin" }], error: null };
  if (call.table === "sellers") return {
    data: [
      { name: "Ítalo", email: "italo@example.com", auth_user_id: "u1" },
      { name: "Vendedor", email: "v@example.com", auth_user_id: "u2" },
    ],
    error: null,
  };
  if (call.table === "admin_agent_audit_log") return { data: [], error: null };
  return { data: null, error: null };
};

describe("AdminAgentPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.reset();
    db.setResolver(readOnly);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("carrega números, admins (só sellers com perfil admin) e auditoria com as mesmas consultas", async () => {
    render(<AdminAgentPage />);

    await waitFor(() => expect(screen.getByText("Ítalo")).toBeInTheDocument());
    expect(db.callsTo("admin_agent_numbers")[0].ops).toEqual([
      ["select", ["id, phone, user_id, label, is_active, created_at"]],
      ["order", ["created_at", { ascending: false }]],
    ]);
    expect(db.callsTo("user_profiles")[0].ops).toEqual([["select", ["id, role"]], ["eq", ["role", "admin"]]]);
    expect(db.callsTo("sellers")[0].ops).toEqual([["select", ["name, email, auth_user_id"]]]);
    expect(db.callsTo("admin_agent_audit_log")[0].ops).toEqual([
      ["select", ["id, phone, action, status, error, created_at"]],
      ["order", ["created_at", { ascending: false }]],
      ["limit", [15]],
    ]);
    expect(screen.queryByRole("option", { name: /Vendedor/ })).not.toBeInTheDocument();
  });

  it("CURRENT BEHAVIOR: falha nos perfis ainda mostra os números já lidos e avisa o erro padrão", async () => {
    db.setResolver((call) => call.table === "user_profiles" ? { data: null, error: { message: "rls" } } : readOnly(call));

    render(<AdminAgentPage />);

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("Falha ao carregar dados do assistente."));
    expect(screen.getByText("+5588999998888")).toBeInTheDocument();
  });

  it("autoriza número normalizando o telefone e usando o nome do admin como apelido", async () => {
    render(<AdminAgentPage />);
    await waitFor(() => expect(screen.getByRole("option", { name: /Ítalo/ })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Telefone (WhatsApp)"), { target: { value: "(88) 98888-7777" } });
    fireEvent.change(screen.getByLabelText("Administrador"), { target: { value: "u1" } });
    fireEvent.click(screen.getByRole("button", { name: "Autorizar" }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Número autorizado."));
    const insert = db.callsTo("admin_agent_numbers").find((c) => c.ops[0][0] === "insert");
    expect(insert?.ops).toEqual([["insert", [{ phone: "+5588988887777", user_id: "u1", label: "Ítalo", is_active: true }]]]);
  });

  it("telefone duplicado (23505) mostra mensagem própria", async () => {
    render(<AdminAgentPage />);
    await waitFor(() => expect(screen.getByRole("option", { name: /Ítalo/ })).toBeInTheDocument());
    db.setResolver((call) => call.ops[0]?.[0] === "insert"
      ? { data: null, error: { code: "23505", message: "duplicate" } }
      : readOnly(call));

    fireEvent.change(screen.getByLabelText("Telefone (WhatsApp)"), { target: { value: "88988887777" } });
    fireEvent.change(screen.getByLabelText("Administrador"), { target: { value: "u1" } });
    fireEvent.click(screen.getByRole("button", { name: "Autorizar" }));

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("Este telefone já está cadastrado."));
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it("alterna ativo com updated_at do relógio", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-08-01T12:00:00.000Z"));
    render(<AdminAgentPage />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Ativo" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Ativo" }));

    await waitFor(() => expect(db.callsTo("admin_agent_numbers").some((c) => c.ops[0][0] === "update")).toBe(true));
    const update = db.callsTo("admin_agent_numbers").find((c) => c.ops[0][0] === "update");
    expect(update?.ops).toEqual([
      ["update", [{ is_active: false, updated_at: "2026-08-01T12:00:00.000Z" }]],
      ["eq", ["id", "n1"]],
    ]);
  });

  it("remove número só depois de confirmar", async () => {
    toastConfirmMock.mockResolvedValue(true);
    render(<AdminAgentPage />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Remover" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Remover" }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith("Número removido."));
    const del = db.callsTo("admin_agent_numbers").find((c) => c.ops[0][0] === "delete");
    expect(del?.ops).toEqual([["delete", []], ["eq", ["id", "n1"]]]);
  });
});
