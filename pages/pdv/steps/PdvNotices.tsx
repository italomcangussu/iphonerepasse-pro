import React from 'react';
import { Trash2 } from 'lucide-react';
import { formatDateTimeBRL } from '../../../utils/inputMasks';

type PdvNoticesProps = {
  hasDraftInStorage: boolean;
  onDiscardDraft: () => void;
  originalSaleId: string | null;
  originalSaleDate: string | null;
};

const DraftNotice: React.FC<{ onDiscardDraft: () => void }> = ({ onDiscardDraft }) => (
  <div className="rounded-ios-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-900/20 px-4 py-3 flex items-center justify-between gap-3 text-sm shadow-xs">
    <div className="flex items-center gap-3 min-w-0">
      <span className="text-amber-600 dark:text-amber-400 text-lg flex-shrink-0">📝</span>
      <div className="min-w-0">
        <p className="font-semibold text-amber-900 dark:text-amber-200">Rascunho de venda ativo</p>
        <p className="text-amber-700 dark:text-amber-400 text-xs mt-0.5 truncate">
          Há um rascunho em andamento carregado neste PDV.
        </p>
      </div>
    </div>
    <button
      type="button"
      onClick={onDiscardDraft}
      className="ios-button-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 flex-shrink-0 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium"
    >
      <Trash2 size={14} />
      Descartar rascunho
    </button>
  </div>
);

const EditModeNotice: React.FC<{ originalSaleDate: string | null }> = ({ originalSaleDate }) => (
  <div className="rounded-ios-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 flex items-center gap-3 text-sm">
    <span className="text-amber-600 dark:text-amber-400 text-lg">✏️</span>
    <div>
      <p className="font-semibold text-amber-700 dark:text-amber-300">Modo Edição</p>
      <p className="text-amber-600 dark:text-amber-400 text-xs mt-0.5">
        Você está editando uma venda existente. A venda original já foi estornada.
        {originalSaleDate && ` Data original: ${formatDateTimeBRL(originalSaleDate)}.`}
        {' '}Finalize para salvar as alterações.
      </p>
    </div>
  </div>
);

/** Avisos do topo: rascunho carregado e edição de uma venda já estornada. */
export const PdvNotices: React.FC<PdvNoticesProps> = ({ hasDraftInStorage, onDiscardDraft, originalSaleId, originalSaleDate }) => (
  <>
    {hasDraftInStorage && <DraftNotice onDiscardDraft={onDiscardDraft} />}
    {originalSaleId && <EditModeNotice originalSaleDate={originalSaleDate} />}
  </>
);
