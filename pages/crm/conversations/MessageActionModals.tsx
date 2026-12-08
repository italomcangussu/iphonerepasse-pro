import React from "react";
import { Send } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import type { MessageBubbleMessage } from "../../../components/crm/MessageBubble";
import { getLeadDisplay, type ConversationRow } from "../../../components/crm/conversationUi";

type EditMessageModalProps = {
  message: MessageBubbleMessage | null;
  text: string;
  onTextChange: (text: string) => void;
  running: boolean;
  onCancel: () => void;
  onSave: () => void;
};

/** Modal "Editar mensagem": não fecha enquanto a ação está rodando. */
export const EditMessageModal: React.FC<EditMessageModalProps> = ({ message, text, onTextChange, running, onCancel, onSave }) => {
  const footer = (
    <div className="flex justify-end gap-2">
      <button type="button" className="crm-btn crm-btn-secondary" onClick={onCancel} disabled={running}>Cancelar</button>
      <button type="button" className="crm-btn crm-btn-primary" onClick={onSave} disabled={running || !text.trim()}>
        {running ? "Salvando..." : "Salvar edição"}
      </button>
    </div>
  );

  return (
    <Modal open={Boolean(message)} onClose={() => { if (!running) onCancel(); }} title="Editar mensagem" size="md" footer={footer} initialFocusSelector="#crm-edit-message-text">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Novo texto</span>
        <textarea
          id="crm-edit-message-text"
          className="crm-input min-h-32 w-full resize-y"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          disabled={running}
        />
      </label>
    </Modal>
  );
};

type ForwardMessageModalProps = {
  message: MessageBubbleMessage | null;
  targetConversationId: string;
  onTargetChange: (conversationId: string) => void;
  conversations: ConversationRow[];
  running: boolean;
  onCancel: () => void;
  onForward: () => void;
};

/** Modal "Encaminhar mensagem": prévia do conteúdo e a conversa destino. */
export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  message, targetConversationId, onTargetChange, conversations, running, onCancel, onForward,
}) => {
  const footer = (
    <div className="flex justify-end gap-2">
      <button type="button" className="crm-btn crm-btn-secondary" onClick={onCancel} disabled={running}>Cancelar</button>
      <button type="button" className="crm-btn crm-btn-primary" onClick={onForward} disabled={running || !targetConversationId}>
        <Send size={16} />
        {running ? "Encaminhando..." : "Encaminhar"}
      </button>
    </div>
  );

  return (
    <Modal open={Boolean(message)} onClose={() => { if (!running) onCancel(); }} title="Encaminhar mensagem" size="md" footer={footer}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
          <p className="line-clamp-3 whitespace-pre-wrap">{message?.content || (message?.media_url ? "[mídia]" : "Mensagem sem conteúdo")}</p>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Conversa destino</span>
          <select className="crm-input w-full" value={targetConversationId} onChange={(event) => onTargetChange(event.target.value)} disabled={running}>
            <option value="">Selecione uma conversa</option>
            {conversations.map((conv) => (
              <option key={conv.id} value={conv.id}>
                {getLeadDisplay(conv)} · {conv.crm_channels?.name || "Canal indefinido"}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  );
};
