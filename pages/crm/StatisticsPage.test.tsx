import { render, screen, waitFor } from "@testing-library/react";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StatisticsPage from "./StatisticsPage";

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

describe("StatisticsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("carrega get_crm_statistics da loja e mescla com os padrões", async () => {
    rpcMock.mockResolvedValue({ data: { total_leads: 1234, conversion_rate: 12.345 }, error: null });

    render(<StatisticsPage />);

    await waitFor(() => expect(screen.getByText("1.234")).toBeInTheDocument());
    expect(rpcMock).toHaveBeenCalledWith("get_crm_statistics", { p_store_id: "store-1" });
    expect(screen.getByText("12.3%")).toBeInTheDocument();
  });

  it("erro do banco mostra a mensagem padrão (o erro não é instância de Error)", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "boom" } });

    render(<StatisticsPage />);

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("Falha ao carregar estatísticas."));
  });
});
