import { render, screen, waitFor } from "@testing-library/react";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CashbackPage from "./CashbackPage";

const rpcMock = vi.fn();
const toastErrorMock = vi.fn();

vi.mock("../../services/supabase", () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));

vi.mock("../../components/ui/ToastProvider", () => ({
  useToast: () => ({ error: toastErrorMock, success: vi.fn(), info: vi.fn() }),
}));

vi.mock("../../components/crm/useCRMStore", () => ({
  useCRMStore: () => ({ selectedStoreId: "store-1" }),
}));

vi.mock("../../components/crm/CRMPageFrame", () => ({
  default: ({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) => (
    <main><h1>{title}</h1>{actions}{children}</main>
  ),
}));

describe("CashbackPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("carrega get_cashback_summary da loja e lista os leads", async () => {
    rpcMock.mockResolvedValue({
      data: [{ lead_id: "lead-1", lead_name: "Maria", lifetime_value: 5000, purchase_count: 2, cashback_available: 150 }],
      error: null,
    });

    render(<CashbackPage />);

    await waitFor(() => expect(screen.getAllByText("Maria").length).toBeGreaterThan(0));
    expect(rpcMock).toHaveBeenCalledWith("get_cashback_summary", { p_store_id: "store-1" });
  });

  it("resposta que não é lista vira lista vazia", async () => {
    rpcMock.mockResolvedValue({ data: { unexpected: true }, error: null });

    render(<CashbackPage />);

    await waitFor(() => expect(screen.getAllByText("Sem dados de cashback.").length).toBeGreaterThan(0));
  });

  it("erro do banco mostra a mensagem padrão", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "boom" } });

    render(<CashbackPage />);

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("Falha ao carregar cashback."));
  });
});
