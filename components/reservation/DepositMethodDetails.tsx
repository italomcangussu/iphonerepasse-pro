import React from 'react';
import { AlertCircle } from 'lucide-react';
import type { CardBrand, CardFeeSettings } from '../../types';
import { formatCurrencyBRL } from '../../utils/inputMasks';
import { CARD_BRANDS, type CardChargeBreakdown, calculateCardCharge, getCardBrandLabel, getCardInstallmentsMax, getCardRate } from '../../utils/cardFees';

/** O que o detalhe lê e altera do sinal; o rascunho completo vive em ReservationPaymentFields. */
interface DetailDraft {
  method: string;
  amount: string;
  cardBrand: CardBrand;
  installments: number;
  debtInstallments: string;
  debtDueDate: string;
}

interface DepositMethodDetailsProps {
  index: number;
  draft: DetailDraft;
  charge: CardChargeBreakdown | null;
  settings: CardFeeSettings;
  debtError?: string;
  debtInstallmentsId: string;
  disabled: boolean;
  onChange: (changes: Partial<DetailDraft>) => void;
}

const formatRate = (rate: number) => `${rate.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;

/** Trocar a bandeira mantém a parcela quando ela existe na nova tabela (o link vai até 12x). */
const brandChange = (draft: DetailDraft, cardBrand: CardBrand): Partial<DetailDraft> => ({
  cardBrand,
  installments: Math.min(draft.installments, getCardInstallmentsMax(cardBrand)),
});

const ChargeSummary: React.FC<{ charge: CardChargeBreakdown; label: string }> = ({ charge, label }) => (
  <p className="text-xs app-text-secondary" aria-live="polite">
    Cliente paga <strong className="app-text-primary">{formatCurrencyBRL(charge.customerAmount)}</strong> {label}
    {charge.feeAmount > 0 && <> (acréscimo de {formatCurrencyBRL(charge.feeAmount)}, taxa {formatRate(charge.feeRate)})</>}.
    {' '}Abate {formatCurrencyBRL(charge.netAmount)} do aparelho.
  </p>
);

interface CardDetailsProps {
  index: number;
  draft: DetailDraft;
  charge: CardChargeBreakdown;
  settings: CardFeeSettings;
  disabled: boolean;
  onChange: (changes: Partial<DetailDraft>) => void;
}

const CardDetails: React.FC<CardDetailsProps> = ({ index, draft, charge, settings, disabled, onChange }) => {
  const brandLabelId = `reservation-deposit-brand-${index + 1}`;
  const installmentsId = `reservation-deposit-installments-${index + 1}`;
  const options = Array.from({ length: getCardInstallmentsMax(draft.cardBrand) }, (_, position) => {
    const installments = position + 1;
    return calculateCardCharge(charge.netAmount, getCardRate(settings, draft.cardBrand, installments), installments);
  });
  return (
    <div className="space-y-2">
      <div>
        <p id={brandLabelId} className="ios-label">Bandeira</p>
        <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby={brandLabelId}>
          {CARD_BRANDS.map((brand) => (
            <button
              key={brand}
              type="button"
              aria-pressed={draft.cardBrand === brand}
              className={`ios-button-secondary min-h-11 px-2 text-xs ${draft.cardBrand === brand ? 'border-brand-500 text-brand-600 dark:text-brand-300' : ''}`}
              onClick={() => onChange(brandChange(draft, brand))}
              disabled={disabled}
            >
              {getCardBrandLabel(brand)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="ios-label" htmlFor={installmentsId}>Parcelas</label>
        <select
          id={installmentsId}
          className="ios-input"
          value={charge.installments}
          onChange={(event) => onChange({ installments: Number(event.target.value) })}
          disabled={disabled}
        >
          {options.map((option) => (
            <option key={option.installments} value={option.installments}>
              {option.installments}x de {formatCurrencyBRL(option.installmentAmount)} · total {formatCurrencyBRL(option.customerAmount)}
            </option>
          ))}
        </select>
      </div>
      <ChargeSummary charge={charge} label={`em ${charge.installments}x no ${draft.cardBrand === 'link' ? 'link' : 'cartão'}`} />
    </div>
  );
};

interface DebtDetailsProps {
  index: number;
  draft: DetailDraft;
  error?: string;
  installmentsId: string;
  disabled: boolean;
  onChange: (changes: Partial<DetailDraft>) => void;
}

const DebtDetails: React.FC<DebtDetailsProps> = ({ index, draft, error, installmentsId, disabled, onChange }) => {
  const dueDateId = `reservation-deposit-debt-due-date-${index + 1}`;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <label className="ios-label" htmlFor={installmentsId}>Parcelas da dívida</label>
          <input
            id={installmentsId}
            type="number"
            min={1}
            inputMode="numeric"
            className={`ios-input ${error ? 'ios-input-error' : ''}`}
            value={draft.debtInstallments}
            onChange={(event) => onChange({ debtInstallments: event.target.value })}
            disabled={disabled}
            aria-invalid={!!error}
            aria-describedby={error ? `${installmentsId}-error` : undefined}
          />
        </div>
        <div className="min-w-0">
          <label className="ios-label" htmlFor={dueDateId}>1º vencimento</label>
          <input
            id={dueDateId}
            type="date"
            className="ios-input"
            value={draft.debtDueDate}
            onChange={(event) => onChange({ debtDueDate: event.target.value })}
            disabled={disabled}
          />
        </div>
      </div>
      {error && (
        <p id={`${installmentsId}-error`} role="alert" className="flex items-start gap-1.5 text-ios-footnote font-medium text-red-600 dark:text-red-400">
          <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      <p className="text-xs app-text-secondary">
        Não entra no caixa agora. Vira dívida do cliente quando a venda for concluída no PDV.
      </p>
    </div>
  );
};

/** Detalhes da forma escolhida: cartão (bandeira, parcelas, acréscimo), débito (taxa) ou Devedor (parcelas da dívida). */
export const DepositMethodDetails: React.FC<DepositMethodDetailsProps> = ({
  index, draft, charge, settings, debtError, debtInstallmentsId, disabled, onChange,
}) => {
  if (draft.method === 'Cartão' && charge) {
    return <CardDetails index={index} draft={draft} charge={charge} settings={settings} disabled={disabled} onChange={onChange} />;
  }
  if (draft.method === 'Cartão Débito' && charge) return <ChargeSummary charge={charge} label="no débito" />;
  if (draft.method === 'Devedor') {
    return <DebtDetails index={index} draft={draft} error={debtError} installmentsId={debtInstallmentsId} disabled={disabled} onChange={onChange} />;
  }
  return null;
};
