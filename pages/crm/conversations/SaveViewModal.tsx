import React from "react";
import { Bookmark } from "lucide-react";
import Modal from "../../../components/ui/Modal";
import {
  PROVIDER_OPTIONS,
  STATUS_OPTIONS,
  type CRMChannelRow,
  type FilterSnapshot,
} from "../../../components/crm/conversationUi";

type SaveViewModalProps = {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
  name: string;
  onNameChange: (name: string) => void;
  shared: boolean;
  onSharedChange: (shared: boolean) => void;
  filters: FilterSnapshot;
  channels: CRMChannelRow[];
};

/** Modal "Salvar view de filtros" (US-008): nome, compartilhar e resumo dos filtros atuais. */
const SaveViewModal: React.FC<SaveViewModalProps> = ({
  open, onClose, onSave, saving, name, onNameChange, shared, onSharedChange, filters, channels,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title="Salvar view de filtros"
    size="sm"
    footer={
      <div className="flex justify-end gap-2">
        <button type="button" className="crm-btn crm-btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
        <button type="button" className="crm-btn crm-btn-primary" onClick={onSave} disabled={saving || !name.trim()}>
          <Bookmark size={14} />
          {saving ? "Salvando..." : "Salvar"}
        </button>
      </div>
    }
  >
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">Nome da view</span>
        <input className="crm-input w-full" value={name} onChange={(e) => onNameChange(e.target.value)} placeholder="Ex: Meta hoje não respondidas" autoFocus />
      </label>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
        <input type="checkbox" checked={shared} onChange={(e) => onSharedChange(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-brand-600" />
        Compartilhar com toda a equipe
      </label>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
        <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">Filtros que serão salvos:</p>
        <ul className="space-y-0.5">
          <li>Status: {STATUS_OPTIONS.find((o) => o.value === filters.statusFilter)?.label}</li>
          <li>Provider: {PROVIDER_OPTIONS.find((o) => o.value === filters.providerFilter)?.label}</li>
          <li>Canal: {filters.channelFilter === "all" ? "Todos" : channels.find((c) => c.id === filters.channelFilter)?.name || filters.channelFilter}</li>
          <li>Somente não lidas: {filters.showOnlyUnread ? "Sim" : "Não"}</li>
        </ul>
      </div>
    </div>
  </Modal>
);

export default SaveViewModal;
