import React from 'react';
import Modal from '../../../components/ui/Modal';
import { calculateCardCharge } from '../../../utils/cardFees';
import { maskDecimalInput, parseDecimalBRL } from '../../../utils/inputMasks';
import { EntryAccountSelect, NetAmountInput } from './EntryAccountSelect';
import type {
  BasicPaymentForm,
  BasicPaymentType,
  DebitCardPaymentForm,
  DebtPaymentForm,
  FormSetter
} from './paymentForms';

type ModalFooterProps = { onCancel: () => void; confirmLabel: string };

const SubmitFooter: React.FC<ModalFooterProps> = ({ onCancel, confirmLabel }) => (
  <div className="flex justify-end gap-3">
    <button type="button" className="ios-button-secondary" onClick={onCancel}>
      Cancelar
    </button>
    <button type="submit" className="ios-button-primary">
      {confirmLabel}
    </button>
  </div>
);

type PaymentModalProps<T> = {
  open: boolean;
  onClose: () => void;
  form: T;
  setForm: FormSetter<T>;
  onConfirm: () => void;
};

/** Pix ou Dinheiro: valor líquido e conta de entrada. */
export const BasicPaymentModal: React.FC<PaymentModalProps<BasicPaymentForm> & { type: BasicPaymentType }> = ({
  open,
  onClose,
  type,
  form,
  setForm,
  onConfirm
}) => (
  <Modal
    open={open}
    onClose={() => onClose()}
    title={`Adicionar ${type}`}
    size="sm"
    centered={false}
    onSubmit={onConfirm}
    footer={<SubmitFooter onCancel={() => onClose()} confirmLabel="Adicionar" />}
  >
    <div className="space-y-4">
      <div>
        <NetAmountInput
          id="pdv-basic-payment-amount"
          value={form.amount}
          onChange={(value) => setForm((prev) => ({ ...prev, amount: maskDecimalInput(value) }))}
        />
      </div>
      <div>
        <EntryAccountSelect
          id="pdv-basic-payment-account"
          value={form.account}
          onChange={(account) => setForm((prev) => ({ ...prev, account }))}
        />
      </div>
    </div>
  </Modal>
);

/** Cartão de débito: taxa única configurada, o cliente paga o bruto. */
export const DebitCardPaymentModal: React.FC<PaymentModalProps<DebitCardPaymentForm> & { debitRate: number }> = ({
  open,
  onClose,
  form,
  setForm,
  debitRate,
  onConfirm
}) => (
  <Modal
    open={open}
    onClose={() => onClose()}
    title="Adicionar Cartão Débito"
    size="sm"
    centered={false}
    onSubmit={onConfirm}
    footer={<SubmitFooter onCancel={() => onClose()} confirmLabel="Adicionar Débito" />}
  >
    <div className="space-y-4">
      <div>
        <NetAmountInput
          id="pdv-debit-card-payment-net-amount"
          value={form.netAmount}
          onChange={(value) => setForm((prev) => ({ ...prev, netAmount: maskDecimalInput(value) }))}
        />
      </div>
      <div>
        <EntryAccountSelect
          id="pdv-debit-card-payment-account"
          value={form.account}
          onChange={(account) => setForm((prev) => ({ ...prev, account }))}
        />
      </div>
      <div className="rounded-ios-lg border app-border p-3">
        <p className="text-xs app-text-muted mb-1">Taxa configurada</p>
        <p className="text-ios-subhead font-semibold app-text-primary">{Number(debitRate || 0).toFixed(2)}%</p>
        <p className="text-xs app-text-muted mt-1">
          Cliente paga R$ {calculateCardCharge(parseDecimalBRL(form.netAmount), debitRate, 1).customerAmount.toLocaleString('pt-BR')}
        </p>
      </div>
    </div>
  </Modal>
);

/** Devedor: o restante vira dívida do cliente, em parcelas. */
export const DebtPaymentModal: React.FC<PaymentModalProps<DebtPaymentForm> & { remaining: number }> = ({
  open,
  onClose,
  form,
  setForm,
  remaining,
  onConfirm
}) => (
  <Modal
    open={open}
    onClose={() => onClose()}
    title="Configurar Devedor"
    size="sm"
    centered={false}
    onSubmit={onConfirm}
    footer={<SubmitFooter onCancel={() => onClose()} confirmLabel="Confirmar" />}
  >
    <div className="space-y-4">
      <div className="ios-card p-3">
        <p className="text-xs app-text-muted mb-1">Valor em aberto</p>
        <p className="text-ios-title-3 font-bold text-brand-500">R$ {remaining.toLocaleString('pt-BR')}</p>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <div>
          <label htmlFor="pdv-debt-payment-installments" className="ios-label">Parcelas</label>
          <input
            id="pdv-debt-payment-installments"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            className="ios-input"
            onFocus={(e) => e.target.select()}
            value={form.installmentsTotal}
            onChange={(e) => setForm((prev) => ({ ...prev, installmentsTotal: e.target.value }))}
          />
        </div>
        <div>
          <label htmlFor="pdv-debt-payment-due-date" className="ios-label">1º Vencimento (opcional)</label>
          <input
            id="pdv-debt-payment-due-date"
            type="date"
            className="ios-input"
            value={form.dueDate}
            onChange={(e) => setForm((prev) => ({ ...prev, dueDate: e.target.value }))}
          />
        </div>
      </div>
      <div>
        <label htmlFor="pdv-debt-payment-notes" className="ios-label">Observação (opcional)</label>
        <textarea
          id="pdv-debt-payment-notes"
          className="ios-input min-h-20"
          value={form.notes}
          onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
          placeholder="Ex: parcela mensal todo dia 10"
        />
      </div>
    </div>
  </Modal>
);
