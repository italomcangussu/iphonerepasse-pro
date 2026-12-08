import { useCallback, useMemo, useState } from "react";
import { useDisclosure } from "../../../hooks/useDisclosure";
import { normalizePhone } from "../../../lib/phone";
import * as conversationsApi from "../../../services/crm/conversationsApi";
import type { useToast } from "../../../components/ui/ToastProvider";
import type { CRMChannelRow } from "../../../components/crm/conversationUi";
import { toUazTalkId } from "./attachmentRules";

export type NewConversationForm = { name: string; phone: string; email: string; channelId: string };

const EMPTY_FORM: NewConversationForm = { name: "", phone: "", email: "", channelId: "" };

/**
 * Garante o lead (upsert pelo telefone) e devolve a conversa dele no canal:
 * a que já existe ou uma nova, aberta e com IA ligada.
 */
const createOrFindConversation = async ({ channel, form, phone }: { channel: CRMChannelRow; form: NewConversationForm; phone: string }) => {
  const leadId = await conversationsApi.upsertManualLead({
    storeId: channel.store_id,
    phone,
    name: form.name.trim() || phone,
    channelId: channel.id,
    email: form.email.trim() || null,
  });
  const resolvedLeadId = String(leadId || "").trim();
  if (!resolvedLeadId) throw new Error("Falha ao resolver o lead.");

  const existing = await conversationsApi.findConversationByLead(channel.store_id, resolvedLeadId);

  let conversationId = String(existing?.id || "");
  if (!conversationId) {
    const created = await conversationsApi.insertConversation({ store_id: channel.store_id, lead_id: resolvedLeadId, channel_id: channel.id, talk_id: toUazTalkId(phone, channel.provider), status: "open", ai_enabled: true });
    conversationId = String(created?.id || "");
  }
  if (!conversationId) throw new Error("Falha ao criar a conversa.");

  await conversationsApi.applyChannelToConversation(conversationId, channel.id);
  return { conversationId, existing: Boolean(existing) };
};

type UseNewConversationInput = {
  channels: CRMChannelRow[];
  activeChannels: CRMChannelRow[];
  /** Chamado depois de criar/localizar: recarrega a lista e abre a conversa. */
  onReady: (conversationId: string) => Promise<void>;
  toast: ReturnType<typeof useToast>;
};

/** Modal "Nova conversa": formulário, canal preferido (UAZAPI) e criação. */
export const useNewConversation = ({ channels, activeChannels, onReady, toast }: UseNewConversationInput) => {
  const { isOpen: isNewConversationOpen, open: openNewConversation, close: closeNewConversation } = useDisclosure();
  const [isCreatingConversation, setIsCreatingConversation] = useState(false);
  const [newConversationForm, setNewConversationForm] = useState<NewConversationForm>(EMPTY_FORM);
  const normalizedNewConversationPhone = useMemo(() => normalizePhone(newConversationForm.phone), [newConversationForm.phone]);

  const openNewConversationModal = useCallback(() => {
    const preferred = activeChannels.find((c) => c.provider === "uazapi") || activeChannels[0] || channels[0];
    setNewConversationForm({ ...EMPTY_FORM, channelId: preferred?.id || "" });
    openNewConversation();
  }, [activeChannels, channels, openNewConversation]);

  const createNewConversation = useCallback(async () => {
    const channel = channels.find((c) => c.id === newConversationForm.channelId);
    const phone = normalizePhone(newConversationForm.phone);
    if (!channel) { toast.error("Selecione um canal."); return; }
    if (!phone) { toast.error("Informe um telefone válido."); return; }
    setIsCreatingConversation(true);
    try {
      const { conversationId, existing } = await createOrFindConversation({ channel, form: newConversationForm, phone });
      closeNewConversation();
      setNewConversationForm(EMPTY_FORM);
      await onReady(conversationId);
      toast.success(existing ? "Conversa localizada." : "Conversa criada.");
    } catch (error: unknown) {
      toast.error((error as Error)?.message || "Falha ao criar conversa.");
    } finally {
      setIsCreatingConversation(false);
    }
  }, [channels, closeNewConversation, newConversationForm, onReady, toast]);

  return {
    isNewConversationOpen, closeNewConversation, openNewConversationModal,
    isCreatingConversation, createNewConversation,
    newConversationForm, setNewConversationForm, normalizedNewConversationPhone,
  };
};
