import React from 'react';
import { CreditCard, Trash2 } from 'lucide-react';
import { formatCurrency } from '../pdvFormat';

type FinishSalePanelProps = {
  remaining: number;
  hasPaymentPending: boolean;
  hasPaymentOverage: boolean;
  canFinish: boolean;
  isFinishingSale: boolean;
  finishLabel: string;
  onSaveDraft: () => void;
  onDiscardDraft: () => void;
  onFinish: () => void;
};

const CardSurchargeHint: React.FC = () => (
  <details className="mt-3 rounded-ios-lg border app-border p-3">
    <summary className="flex min-h-6 items-center gap-2 cursor-pointer list-none select-none">
      <CreditCard size={18} className="text-brand-500" />
      <span className="text-sm font-semibold app-text-primary">Cartão com Acréscimo</span>
    </summary>
    <p className="text-sm app-text-secondary mt-3">
      No cartão de crédito e débito, o valor informado no PDV é líquido para a loja. O cliente paga o valor bruto com acréscimo conforme a taxa configurada.
    </p>
  </details>
);

const DraftButtons: React.FC<Pick<FinishSalePanelProps, 'onSaveDraft' | 'onDiscardDraft'>> = ({ onSaveDraft, onDiscardDraft }) => (
  <div className="grid grid-cols-2 gap-2">
    <button type="button" onClick={onSaveDraft} className="w-full ios-button-secondary">
      Salvar rascunho
    </button>

    <button
      type="button"
      onClick={onDiscardDraft}
      className="w-full ios-button-secondary text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-1.5"
    >
      <Trash2 size={16} />
      Descartar rascunho
    </button>
  </div>
);

/** Fim da etapa 3: explicação do acréscimo, restante, rascunho e o botão de finalizar. */
export const FinishSalePanel: React.FC<FinishSalePanelProps> = (props) => {
  const isOff = props.hasPaymentPending || props.hasPaymentOverage;
  return (
    <>
      <CardSurchargeHint />
      <div className="mt-3 md:mt-5 lg:mt-4 pt-3 md:pt-4 border-t app-border space-y-2">
        <div className="flex justify-between mb-3">
          <span className="app-text-muted">Restante</span>
          <span className={`font-bold text-ios-title-3 ${isOff ? 'text-ios-red' : 'text-green-600'}`}>
            R$ {formatCurrency(props.remaining)}
          </span>
        </div>
        {props.hasPaymentOverage && (
          <p className="text-xs text-red-600">
            Pagamento excedente detectado. Remova ou ajuste uma forma de pagamento.
          </p>
        )}

        <DraftButtons {...props} />

        <button
          type="button"
          onClick={props.onFinish}
          disabled={props.isFinishingSale}
          className={`w-full min-h-[50px] text-ios-body font-semibold rounded-ios ${
            props.canFinish ? 'ios-button-primary' : 'ios-button-secondary opacity-60 cursor-not-allowed'
          }`}
        >
          {props.finishLabel}
        </button>
      </div>
    </>
  );
};
