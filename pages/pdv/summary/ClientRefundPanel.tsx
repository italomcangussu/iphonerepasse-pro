import React from 'react';
import type { FinancialAccount } from '../../../types';
import { CASH_EQUIVALENT_ACCOUNTS } from '../../../utils/financialAccounts';
import type { ClientRefundMethod } from '../buildSalePayload';
import { formatCurrency } from '../pdvFormat';
import { PDV_CLIENT_REFUND_METHODS, type ClientPaymentMode } from './clientRefund';

export type ClientRefundForm = {
  mode: ClientPaymentMode;
  account: FinancialAccount;
  method: ClientRefundMethod;
  notes: string;
  dueDate: string;
};

export type ClientRefundHandlers = {
  onModeChange: (mode: ClientPaymentMode) => void;
  onAccountChange: (account: FinancialAccount) => void;
  onMethodChange: (method: ClientRefundMethod) => void;
  onNotesChange: (notes: string) => void;
  onDueDateChange: (dueDate: string) => void;
};

type ClientRefundPanelProps = {
  amount: number;
  form: ClientRefundForm;
  handlers: ClientRefundHandlers;
};

const MODE_OPTIONS: Array<{ mode: ClientPaymentMode; label: string }> = [
  { mode: 'immediate', label: 'Pagar agora' },
  { mode: 'payable_debt', label: 'Dívida ativa' }
];

const selectedClass = (isSelected: boolean): string =>
  `ios-button-secondary text-sm ${isSelected ? 'border-brand-500 text-brand-600' : ''}`;

const OwedBanner: React.FC<{ amount: number }> = ({ amount }) => (
  <div className="rounded-ios-lg border border-amber-400 bg-amber-50 dark:bg-amber-900/20 p-3">
    <p className="text-xs uppercase tracking-widest text-amber-700 dark:text-amber-400 font-semibold mb-1">
      Loja deve ao cliente
    </p>
    <p className="text-xl font-bold text-amber-700 dark:text-amber-300 tabular-nums">
      R$ {formatCurrency(amount)}
    </p>
    <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
      Trade-in recebido supera o valor da venda.
    </p>
  </div>
);

const ImmediateRefundFields: React.FC<ClientRefundPanelProps> = ({ form, handlers }) => (
  <div className="space-y-3">
    <div>
      <label htmlFor="pdv-client-payment-account" className="ios-label">Origem do pagamento</label>
      <select
        id="pdv-client-payment-account"
        className="ios-input"
        value={form.account}
        onChange={(e) => handlers.onAccountChange(e.target.value as FinancialAccount)}
      >
        {CASH_EQUIVALENT_ACCOUNTS.map((acc) => (
          <option key={acc} value={acc}>{acc}</option>
        ))}
      </select>
    </div>
    <div>
      <label className="ios-label">Forma de pagamento ao cliente</label>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2" role="group" aria-label="Forma de pagamento ao cliente">
        {PDV_CLIENT_REFUND_METHODS.map((method) => (
          <button
            key={method}
            type="button"
            onClick={() => handlers.onMethodChange(method)}
            aria-pressed={form.method === method}
            className={selectedClass(form.method === method)}
          >
            {method}
          </button>
        ))}
      </div>
    </div>
  </div>
);

const PayableDebtFields: React.FC<ClientRefundPanelProps> = ({ form, handlers }) => (
  <div className="space-y-3">
    <div>
      <label htmlFor="pdv-client-payment-due-date" className="ios-label">Prazo previsto (opcional)</label>
      <input
        id="pdv-client-payment-due-date"
        type="date"
        className="ios-input"
        value={form.dueDate}
        onChange={(e) => handlers.onDueDateChange(e.target.value)}
      />
    </div>
  </div>
);

/** Troca maior que a venda: a loja paga a diferença agora ou registra como dívida a pagar. */
export const ClientRefundPanel: React.FC<ClientRefundPanelProps> = (props) => {
  const { amount, form, handlers } = props;
  return (
    <div className="mt-3 md:mt-5 lg:mt-4 space-y-3">
      <OwedBanner amount={amount} />

      <div>
        <p className="ios-section-header px-0 mb-2">Modalidade de pagamento</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Modalidade de pagamento">
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.mode}
              type="button"
              onClick={() => handlers.onModeChange(option.mode)}
              aria-pressed={form.mode === option.mode}
              className={selectedClass(form.mode === option.mode)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {form.mode === 'immediate' && <ImmediateRefundFields {...props} />}
      {form.mode === 'payable_debt' && <PayableDebtFields {...props} />}

      <div>
        <label htmlFor="pdv-client-payment-notes" className="ios-label">Observação interna (opcional)</label>
        <input
          id="pdv-client-payment-notes"
          type="text"
          className="ios-input"
          value={form.notes}
          onChange={(e) => handlers.onNotesChange(e.target.value)}
          placeholder="Ex: cliente voltará para receber"
        />
      </div>
    </div>
  );
};
