import React from "react";
import { Plus } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import { getProviderLabel, type CRMChannelRow } from "../../../components/crm/conversationUi";
import type { NewConversationForm } from "./useNewConversation";

type NewConversationModalProps = {
  open: boolean;
  onClose: () => void;
  onCreate: () => void;
  creating: boolean;
  form: NewConversationForm;
  setForm: React.Dispatch<React.SetStateAction<NewConversationForm>>;
  normalizedPhone: string | null;
  activeChannels: CRMChannelRow[];
};

/** Modal "Nova conversa": nome, telefone (com a prévia do número UAZAPI), e-mail e canal. */
const NewConversationModal: React.FC<NewConversationModalProps> = ({
  open, onClose, onCreate, creating, form, setForm, normalizedPhone, activeChannels,
}) => {
  const footer = (
    <div className="flex justify-end gap-2">
      <button type="button" className="crm-btn crm-btn-secondary" onClick={onClose} disabled={creating}>Cancelar</button>
      <button type="button" className="crm-btn crm-btn-primary" onClick={onCreate} disabled={creating || !form.channelId || !normalizedPhone}>
        <Plus size={16} />
        {creating ? "Criando" : "Criar conversa"}
      </button>
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="Nova conversa" size="md" footer={footer} initialFocusSelector="#new-conversation-lead-name">
      <div className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Nome do lead</span>
          <input id="new-conversation-lead-name" className="crm-input w-full" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Nome do contato" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Telefone</span>
          <input className="crm-input w-full" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} placeholder="(85) 99999-0000" inputMode="tel" />
          {normalizedPhone && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">Envio UAZAPI: {normalizedPhone}</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">E-mail</span>
          <input className="crm-input w-full" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="email@exemplo.com" type="email" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Canal</span>
          <select className="crm-input w-full" value={form.channelId} onChange={(e) => setForm((p) => ({ ...p, channelId: e.target.value }))}>
            <option value="">Selecione um canal</option>
            {activeChannels.map((c) => <option key={c.id} value={c.id}>{c.name || c.id} · {getProviderLabel(c.provider)}</option>)}
          </select>
        </label>
      </div>
    </Modal>
  );
};

export default NewConversationModal;
