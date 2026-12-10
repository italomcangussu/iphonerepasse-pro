import React, { useMemo } from 'react';
import Modal from '../../../components/ui/Modal';
import type { CardFeeSettings } from '../../../types';
import { calculateCardCharge, getCardInstallmentsMax, getCardRate } from '../../../utils/cardFees';
import { maskDecimalInput, parseDecimalBRL } from '../../../utils/inputMasks';
import { EntryAccountSelect, NetAmountInput } from './EntryAccountSelect';
import type { CardBrand, CardPaymentForm, FormSetter } from './paymentForms';

type CardPaymentModalProps = {
  open: boolean;
  onClose: () => void;
  form: CardPaymentForm;
  setForm: FormSetter<CardPaymentForm>;
  cardFeeSettings: CardFeeSettings;
  onConfirm: () => void;
};

const BRAND_OPTIONS: Array<{ brand: CardBrand; label: string; selectedClassName: string }> = [
  { brand: 'visa_master', label: 'Visa / Master', selectedClassName: 'border-green-500 text-green-600' },
  { brand: 'outras', label: 'Outras', selectedClassName: 'border-orange-500 text-orange-600' },
  { brand: 'link', label: 'Link de pagamento', selectedClassName: 'border-blue-500 text-blue-600' }
];

/** Trocar de bandeira mantém a parcela escolhida quando ela existe na nova tabela (o link vai até 12x). */
const withBrand = (form: CardPaymentForm, brand: CardBrand): CardPaymentForm => ({
  ...form,
  brand,
  selectedInstallments: Math.min(form.selectedInstallments, getCardInstallmentsMax(brand))
});

/** Crédito: o valor é líquido para a loja; cada parcela mostra quanto o cliente paga. */
export const CardPaymentModal: React.FC<CardPaymentModalProps> = ({ open, onClose, form, setForm, cardFeeSettings, onConfirm }) => {
  const cardRows = useMemo(() => {
    const netAmount = parseDecimalBRL(form.netAmount);
    return Array.from({ length: getCardInstallmentsMax(form.brand) }, (_, index) => {
      const installments = index + 1;
      const rate = getCardRate(cardFeeSettings, form.brand, installments);
      const result = calculateCardCharge(netAmount, rate, installments);
      return { installments, rate, ...result };
    });
  }, [cardFeeSettings, form.brand, form.netAmount]);

  return (
    <Modal
      open={open}
      onClose={() => onClose()}
      title="Adicionar Cartão"
      size="xl"
      centered={false}
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" className="ios-button-secondary" onClick={() => onClose()}>
            Cancelar
          </button>
          <button type="button" className="ios-button-primary" onClick={onConfirm}>
            Adicionar Cartão
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-3">
          <div className="md:col-span-2 lg:col-span-3">
            <NetAmountInput
              id="pdv-card-payment-net-amount"
              value={form.netAmount}
              onChange={(value) => setForm((prev) => ({ ...prev, netAmount: maskDecimalInput(value) }))}
            />
          </div>
          <div className="md:col-span-2 lg:col-span-3">
            <EntryAccountSelect
              id="pdv-card-payment-account"
              value={form.account}
              onChange={(account) => setForm((prev) => ({ ...prev, account }))}
            />
          </div>
          <div className="md:col-span-2 lg:col-span-6">
            <p id="pdv-card-brand-label" className="ios-label">Bandeira</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="pdv-card-brand-label">
              {BRAND_OPTIONS.map((option) => (
                <button
                  key={option.brand}
                  type="button"
                  aria-pressed={form.brand === option.brand}
                  className={`ios-button-secondary text-xs ${form.brand === option.brand ? option.selectedClassName : ''}`}
                  onClick={() => setForm((prev) => withBrand(prev, option.brand))}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-ios-lg border app-border p-2 md:p-3">
          <p id="pdv-card-installments-label" className="text-xs uppercase tracking-wide app-text-muted mb-2">
            Escolha as parcelas
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2" role="group" aria-labelledby="pdv-card-installments-label">
            {cardRows.map((row) => {
              const isSelected = form.selectedInstallments === row.installments;
              return (
                <button
                  key={row.installments}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, selectedInstallments: row.installments }))}
                  aria-pressed={isSelected}
                  aria-label={`${row.installments}x ${form.brand === 'link' ? 'no link' : 'no cartão'}`}
                  className={`text-left rounded-ios border px-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/20'
                      : 'app-border app-surface-soft-hover'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-brand-500">{row.installments}x</span>
                    <span className="text-xs font-semibold app-text-primary">
                      R$ {row.customerAmount.toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <p className="text-ios-caption app-text-muted mt-1">
                    Taxa {row.rate.toFixed(2)}% • Parcela R$ {row.installmentAmount.toLocaleString('pt-BR')}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
};
