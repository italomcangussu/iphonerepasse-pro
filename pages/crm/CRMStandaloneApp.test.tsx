import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CRMStandaloneApp from "./CRMStandaloneApp";

const { useAuthMock, invokeMock, setSessionMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  invokeMock: vi.fn(),
  setSessionMock: vi.fn(),
}));

vi.mock("../../services/dataContext", () => ({
  DataProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../components/crm/useCRMStore", () => ({
  CRMStoreProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock("../../services/supabase", () => ({
  supabase: {
    functions: { invoke: invokeMock },
    auth: { setSession: setSessionMock },
  },
}));

vi.mock("../../components/auth/ProtectedRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../components/auth/PublicOnlyRoute", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../Login", () => ({
  default: () => <div>tela de login</div>,
}));

vi.mock("../../components/crm/CRMStandaloneLayout", async () => {
  const { Outlet } = await import("react-router-dom");
  return { default: () => <Outlet /> };
});

vi.mock("./ConversationsPage", () => ({
  default: () => <div>tela de conversas</div>,
}));

const authState = (overrides: Partial<{ isAuthenticated: boolean; isLoading: boolean; role: string }>) => ({
  isAuthenticated: false,
  isLoading: false,
  role: "seller",
  ...overrides,
});

describe("CRMStandaloneApp — handoff de sessão (?handoff=)", () => {
  beforeEach(() => {
    useAuthMock.mockReset();
    invokeMock.mockReset();
    setSessionMock.mockReset();
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("troca o código por sessão, grava a sessão e tira o handoff da URL", async () => {
    window.history.replaceState(null, "", "/?handoff=%20abc123%20&tab=x");
    useAuthMock.mockReturnValue(authState({ isAuthenticated: false }));
    invokeMock.mockResolvedValue({
      data: { success: true, session: { access_token: "tok-a", refresh_token: "tok-r" } },
      error: null,
    });
    setSessionMock.mockResolvedValue({ data: {}, error: null });

    render(<CRMStandaloneApp />);

    await waitFor(() => expect(window.location.search).toBe("?tab=x"));
    expect(invokeMock).toHaveBeenCalledWith("crm-auth-handoff", {
      body: { action: "consume", code: "abc123" },
    });
    expect(setSessionMock).toHaveBeenCalledWith({ access_token: "tok-a", refresh_token: "tok-r" });
    expect(await screen.findByText("tela de conversas")).toBeInTheDocument();
  });

  it("manda para o login quando a função devolve erro", async () => {
    window.history.replaceState(null, "", "/?handoff=abc");
    useAuthMock.mockReturnValue(authState({ isAuthenticated: false }));
    invokeMock.mockResolvedValue({ data: null, error: { message: "boom" } });

    render(<CRMStandaloneApp />);

    await waitFor(() => expect(window.location.pathname).toBe("/login"));
    expect(setSessionMock).not.toHaveBeenCalled();
    expect(await screen.findByText("tela de login")).toBeInTheDocument();
  });

  it("manda para o login quando a resposta não traz os dois tokens", async () => {
    window.history.replaceState(null, "", "/?handoff=abc");
    useAuthMock.mockReturnValue(authState({ isAuthenticated: false }));
    invokeMock.mockResolvedValue({
      data: { success: true, session: { access_token: "tok-a" } },
      error: null,
    });

    render(<CRMStandaloneApp />);

    await waitFor(() => expect(window.location.pathname).toBe("/login"));
    expect(setSessionMock).not.toHaveBeenCalled();
  });

  it("manda para o login quando gravar a sessão falha", async () => {
    window.history.replaceState(null, "", "/?handoff=abc");
    useAuthMock.mockReturnValue(authState({ isAuthenticated: false }));
    invokeMock.mockResolvedValue({
      data: { success: true, session: { access_token: "tok-a", refresh_token: "tok-r" } },
      error: null,
    });
    setSessionMock.mockResolvedValue({ data: null, error: { message: "sessão inválida" } });

    render(<CRMStandaloneApp />);

    await waitFor(() => expect(window.location.pathname).toBe("/login"));
  });

  it("já autenticado: só tira o handoff da URL, sem chamar a função", async () => {
    window.history.replaceState(null, "", "/?handoff=abc");
    useAuthMock.mockReturnValue(authState({ isAuthenticated: true }));

    render(<CRMStandaloneApp />);

    await waitFor(() => expect(window.location.search).toBe(""));
    expect(invokeMock).not.toHaveBeenCalled();
    expect(await screen.findByText("tela de conversas")).toBeInTheDocument();
  });

  it("enquanto a autenticação carrega, não consome o código", async () => {
    window.history.replaceState(null, "", "/?handoff=abc");
    useAuthMock.mockReturnValue(authState({ isLoading: true }));

    render(<CRMStandaloneApp />);

    expect(await screen.findByText("tela de conversas")).toBeInTheDocument();
    expect(invokeMock).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?handoff=abc");
  });
});
