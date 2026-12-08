import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConversationsPage from "./ConversationsPage";
import { fakeDb } from "./conversations/testing/fakeSupabase";

// Comportamento do menu "Opções do lead". O cabeçalho da conversa usa
// `liquid-glass-strong` (backdrop-filter), que vira o bloco de contenção de todo
// descendente position:fixed. A folha do celular precisa ir por portal para o
// <body>, senão ancora no cabeçalho, no topo da tela, fora da área visível.

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), confirm: vi.fn() }));

vi.mock("../../components/ui/ToastProvider", () => ({ useToast: () => toast }));
vi.mock("../../components/crm/CRMPageFrame", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("../../contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "user-1", email: "v@example.com", user_metadata: {} } }) }));
vi.mock("../../services/supabase", async () => ({
  supabase: (await import("./conversations/testing/fakeSupabase")).fakeSupabase,
}));
vi.mock("react-router-dom", () => ({ useParams: () => ({}) }));

const conversation = {
  id: "conv-1",
  store_id: "store-1",
  lead_id: "lead-1",
  channel_id: "channel-1",
  status: "open",
  unread_count: 0,
  message_count: 0,
  last_message_at: "2026-05-05T12:00:00.000Z",
  crm_leads: { id: "lead-1", name: "Maria Silva", phone: "+5585999990000", avatar_url: null },
  crm_channels: { id: "channel-1", name: "WhatsApp Geral", provider: "uazapi" },
};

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

const openThread = async (mobile: boolean) => {
  setViewport(mobile);
  render(<ConversationsPage />);
  if (mobile) fireEvent.click(await screen.findByRole("button", { name: /Maria Silva/ }));
  const header = await screen.findByTestId("crm-conversation-compact-header");
  fireEvent.click(within(header).getByRole("button", { name: "Opções do lead" }));
  return header;
};

beforeEach(() => {
  vi.clearAllMocks();
  fakeDb.reset();
  fakeDb.setTable("crm_conversations", [conversation]);
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn();
});

describe("ConversationsPage lead options", () => {
  it("portals the mobile lead-options sheet to document.body, outside the header", async () => {
    const header = await openThread(true);

    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByRole("heading", { name: "Opções do Lead" })).toBeInTheDocument();
    expect(sheet.parentElement).toBe(document.body);
    expect(header.contains(sheet)).toBe(false);
    expect(sheet).toHaveClass("fixed", "inset-x-0", "bottom-0");
  });

  it("keeps the mobile sheet open on taps inside it and closes it from its own backdrop", async () => {
    await openThread(true);
    const sheet = await screen.findByRole("dialog");

    fireEvent.pointerDown(within(sheet).getByRole("heading", { name: "Opções do Lead" }));
    fireEvent.pointerDown(document.body);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Fechar opções" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("runs the mobile sheet actions (lead info opens the context modal)", async () => {
    await openThread(true);
    fireEvent.click(await screen.findByRole("button", { name: /Informações do Lead/ }));
    expect(await screen.findByText("Contexto da conversa")).toBeInTheDocument();
  });

  it("keeps the desktop dropdown anchored inside the header trigger (not portaled)", async () => {
    const header = await openThread(false);

    const menu = await screen.findByRole("menu");
    expect(header.contains(menu)).toBe(true);
    expect(menu).toHaveClass("absolute", "right-0", "top-full");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes the desktop dropdown on an outside pointerdown but not on one inside it", async () => {
    await openThread(false);
    const menu = await screen.findByRole("menu");

    fireEvent.pointerDown(menu);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});
