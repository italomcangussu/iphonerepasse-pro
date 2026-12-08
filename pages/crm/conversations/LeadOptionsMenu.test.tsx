import type { ComponentProps } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LazyMotion, domAnimation } from "framer-motion";
import { describe, expect, it, vi } from "vitest";
import LeadOptionsMenu from "./LeadOptionsMenu";

type Props = ComponentProps<typeof LeadOptionsMenu>;

const renderMenu = (overrides: Partial<Props> = {}) => {
  const props: Props = {
    isMobileViewport: false,
    isLeadOptionsOpen: true,
    setIsLeadOptionsOpen: vi.fn(),
    setIsLeadInfoOpen: vi.fn(),
    isRefreshing: false,
    refreshSelectedLead: vi.fn().mockResolvedValue(undefined),
    selectedIsAIHandling: false,
    selectedTransferPending: false,
    selectedHasAIWebhook: true,
    handoffLoading: null,
    assumeConversation: vi.fn().mockResolvedValue(undefined),
    transferConversationToAI: vi.fn().mockResolvedValue(undefined),
    isDeletingLead: false,
    deleteSelectedLead: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(
    <LazyMotion features={domAnimation}>
      <LeadOptionsMenu {...props} />
    </LazyMotion>,
  );
  return props;
};

const labels = (container: HTMLElement) =>
  within(container).getAllByRole(container.getAttribute("role") === "menu" ? "menuitem" : "button")
    .map((button) => button.textContent?.trim());

describe("LeadOptionsMenu", () => {
  it("toggles the menu from the trigger", () => {
    const props = renderMenu({ isLeadOptionsOpen: false });
    const trigger = screen.getByRole("button", { name: "Opções do lead" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(trigger);
    const toggle = vi.mocked(props.setIsLeadOptionsOpen).mock.calls[0][0] as (prev: boolean) => boolean;
    expect(toggle(false)).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  describe.each([
    { variant: "desktop", isMobileViewport: false, container: () => screen.getByRole("menu"), info: "Informações", refresh: "Atualizar" },
    { variant: "mobile", isMobileViewport: true, container: () => screen.getByRole("dialog"), info: "Informações do Lead", refresh: "Atualizar Conversa" },
  ])("$variant", ({ isMobileViewport, container, info, refresh }) => {
    it("lists info, refresh, transfer and delete for a human-handled lead", () => {
      renderMenu({ isMobileViewport });
      const items = labels(container()).filter((label) => label !== "");
      expect(items).toEqual([info, refresh, "Transferir para IA", "Excluir lead"]);
    });

    it("offers to assume when the AI is handling or a transfer is pending", () => {
      renderMenu({ isMobileViewport, selectedIsAIHandling: true });
      expect(within(container()).getByText("Assumir atendimento da IA")).toBeInTheDocument();
    });

    it("shows the in-progress labels and disables the busy actions", () => {
      renderMenu({ isMobileViewport, isRefreshing: true, isDeletingLead: true, handoffLoading: "assume", selectedTransferPending: true });
      const menu = container();
      expect(within(menu).getByText(refresh).closest("button")).toBeDisabled();
      expect(within(menu).getByText("Assumindo...").closest("button")).toBeDisabled();
      expect(within(menu).getByText("Excluindo...").closest("button")).toBeDisabled();
    });

    it("shows 'Transferindo...' and disables the transfer while it runs", () => {
      renderMenu({ isMobileViewport, handoffLoading: "ai" });
      expect(within(container()).getByText("Transferindo...").closest("button")).toBeDisabled();
    });

    it("asks to configure the webhook when the channel has none", () => {
      renderMenu({ isMobileViewport, selectedHasAIWebhook: false });
      expect(within(container()).getByText("Configurar webhook IA")).toBeInTheDocument();
    });

    it("runs each action, closing the menu for info and handoff", () => {
      const props = renderMenu({ isMobileViewport });
      const menu = container();
      fireEvent.click(within(menu).getByText(info));
      expect(props.setIsLeadOptionsOpen).toHaveBeenCalledWith(false);
      expect(props.setIsLeadInfoOpen).toHaveBeenCalledWith(true);

      fireEvent.click(within(menu).getByText(refresh));
      expect(props.refreshSelectedLead).toHaveBeenCalledTimes(1);

      fireEvent.click(within(menu).getByText("Transferir para IA"));
      expect(props.transferConversationToAI).toHaveBeenCalledTimes(1);
      expect(props.setIsLeadOptionsOpen).toHaveBeenCalledTimes(2);

      fireEvent.click(within(menu).getByText("Excluir lead"));
      expect(props.deleteSelectedLead).toHaveBeenCalledTimes(1);
      expect(props.setIsLeadOptionsOpen).toHaveBeenCalledTimes(2);
    });

    it("assumes the conversation from the menu", () => {
      const props = renderMenu({ isMobileViewport, selectedTransferPending: true });
      fireEvent.click(within(container()).getByText("Assumir atendimento da IA"));
      expect(props.assumeConversation).toHaveBeenCalledTimes(1);
      expect(props.setIsLeadOptionsOpen).toHaveBeenCalledWith(false);
    });
  });

  it("portals the mobile sheet with its own close controls", () => {
    const props = renderMenu({ isMobileViewport: true });
    expect(screen.getByRole("dialog").parentElement).toBe(document.body);
    fireEvent.click(screen.getByRole("button", { name: "Fechar opções" }));
    expect(props.setIsLeadOptionsOpen).toHaveBeenCalledWith(false);
  });
});
