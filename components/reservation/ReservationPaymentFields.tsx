import React from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { formatCurrencyBRL, parseCurrencyBRL } from '../../utils/inputMasks';
import type { CardFeeSettings } from '../../types';
import { reservationUnallocatedAmount } from '../../lib/reservationDeposits';
import { PaymentBalance } from './PaymentBalance';
import { DEFAULT_CARD_FEE_SETTINGS } from '../../utils/cardFees';
import { DepositMethodDetails } from './DepositMethodDetails';
import { describeTradeInAdjustments } from '../../lib/reservationTradeIn';
import { SIMULATOR_MAX_TRADE_INS } from '../../utils/simulator';
import {
  type DepositDraft,
  type PaymentFieldErrors,
  type TradeInDraft,
  amountErrorKey,
  amountFieldId,
  cardChargeForDraft,
  debtErrorKey,
  debtInstallmentsFieldId,
  depositPartsFromDrafts,
  emptyDepositDraft,
  emptyTradeInDraft,
  methodErrorKey,
  methodFieldId,
  methodOptionsFor,
  parseDraftAmount,
  tradeInErrorKey,
  tradeInFieldId,
  tradeInFromDrafts,
  withUnallocatedAmount,
} from './paymentDrafts';

export * from './paymentDrafts';
const FieldError = ({ id, children }: { id: string; children: string }) => (
  <p id={id} role="alert" aria-label={children} className="mt-1 flex items-start gap-1.5 text-ios-footnote font-medium text-red-600 dark:text-red-400">
    <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

// Máscara em centavos ao digitar (2-0-0 → R$ 2,00): a vírgula fica sempre
// visível, então o valor salvo é o valor exibido.
const maskCurrency = (value: string) => (/\d/.test(value) ? formatCurrencyBRL(parseCurrencyBRL(value)) : '');

const depositLabel = (index: number, method: string) => {
  const base = method === 'Devedor' ? 'Fica devendo' : 'Sinal';
  return index === 0 ? base : `${base} ${index + 1}`;
};
const depositMethodLabel = (index: number) => (index === 0 ? 'Forma do sinal' : `Forma do sinal ${index + 1}`);
const errorIdFor = (fieldId: string, error?: string) => (error ? `${fieldId}-error` : undefined);

interface DepositRowProps {
  draft: DepositDraft;
  index: number;
  amountError?: string;
  methodError?: string;
  debtError?: string;
  settings: CardFeeSettings;
  disabled: boolean;
  onChange: (changes: Partial<DepositDraft>) => void;
  onRemove: () => void;
}

const DepositRow: React.FC<DepositRowProps> = ({ draft, index, amountError, methodError, debtError, settings, disabled, onChange, onRemove }) => {
  const label = depositLabel(index, draft.method);
  const amountId = amountFieldId(index);
  const methodId = methodFieldId(index);
  const amount = parseDraftAmount(draft.amount) ?? 0;
  const hasAmount = amount > 0;
  return (
    <div className="space-y-2">
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-start">
      <div className="min-w-0">
        <label className="ios-label" htmlFor={amountId}>{label}</label>
        <input
          id={amountId}
          className={`ios-input ${amountError ? 'ios-input-error' : ''}`}
          inputMode="numeric"
          value={draft.amount}
          onChange={(event) => onChange({ amount: maskCurrency(event.target.value) })}
          placeholder={index === 0 ? 'Opcional' : 'R$ 0,00'}
          disabled={disabled}
          aria-invalid={!!amountError}
          aria-describedby={errorIdFor(amountId, amountError)}
        />
        {amountError && <FieldError id={`${amountId}-error`}>{amountError}</FieldError>}
      </div>
      <div className="min-w-0">
        <label className="ios-label" htmlFor={methodId}>{depositMethodLabel(index)}</label>
        <select
          id={methodId}
          className={`ios-input ${methodError ? 'ios-input-error' : ''}`}
          value={draft.method}
          onChange={(event) => onChange({ method: event.target.value })}
          disabled={disabled || !hasAmount}
          aria-invalid={!!methodError}
          aria-describedby={errorIdFor(methodId, methodError)}
        >
          <option value="">Selecione</option>
          {methodOptionsFor(draft.method).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        {methodError && <FieldError id={`${methodId}-error`}>{methodError}</FieldError>}
      </div>
      {index > 0 ? (
        <button
          type="button"
          className="ios-button-secondary mt-6 flex h-11 w-11 items-center justify-center p-0"
          onClick={onRemove}
          disabled={disabled}
          aria-label={`Remover ${label.toLowerCase()}`}
          title={`Remover ${label.toLowerCase()}`}
        >
          <Trash2 size={18} aria-hidden="true" />
        </button>
      ) : (
        <span className="w-11" aria-hidden="true" />
      )}
    </div>
    {hasAmount && (
      <DepositMethodDetails
        index={index}
        draft={draft}
        charge={cardChargeForDraft(draft, amount, settings)}
        settings={settings}
        debtError={debtError}
        debtInstallmentsId={debtInstallmentsFieldId(index)}
        disabled={disabled}
        onChange={onChange}
      />
    )}
    </div>
  );
};

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  disabled: boolean;
  error?: string;
  inputMode?: 'numeric';
  onChange: (value: string) => void;
}

const TextField: React.FC<TextFieldProps> = ({ id, label, value, placeholder, disabled, error, inputMode, onChange }) => (
  <div className="min-w-0">
    <label className="ios-label" htmlFor={id}>{label}</label>
    <input
      id={id}
      className={`ios-input ${error ? 'ios-input-error' : ''}`}
      inputMode={inputMode}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      aria-invalid={!!error}
      aria-describedby={errorIdFor(id, error)}
    />
    {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
  </div>
);

interface TradeInRowProps {
  draft: TradeInDraft;
  index: number;
  error?: string;
  disabled: boolean;
  onChange: (changes: Partial<TradeInDraft>) => void;
  onRemove: () => void;
}

const TradeInRow: React.FC<TradeInRowProps> = ({ draft, index, error, disabled, onChange, onRemove }) => {
  const suffix = index === 0 ? '' : ` ${index + 1}`;
  return (
    <div className="space-y-3">
      {index > 0 && (
        <div className="flex items-center justify-between gap-2 border-t app-border pt-2">
          <p className="text-sm font-semibold app-text-primary">Troca{suffix}</p>
          <button
            type="button"
            className="ios-button-secondary flex h-11 w-11 items-center justify-center p-0"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`Remover troca${suffix}`}
            title={`Remover troca${suffix}`}
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <TextField
          id={tradeInFieldId('description', index)}
          label={`Aparelho da troca${suffix}`}
          value={draft.model}
          placeholder="Opcional · ex.: iPhone 11"
          disabled={disabled}
          error={error}
          onChange={(model) => onChange({ model })}
        />
        <TextField
          id={tradeInFieldId('value', index)}
          label={`Valor da troca${suffix}`}
          value={draft.value}
          placeholder="R$ 0,00"
          inputMode="numeric"
          disabled={disabled}
          onChange={(value) => onChange({ value: maskCurrency(value) })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          id={tradeInFieldId('capacity', index)}
          label={`Armazenamento${suffix}`}
          value={draft.capacity}
          placeholder="Ex.: 64 GB"
          disabled={disabled}
          onChange={(capacity) => onChange({ capacity })}
        />
        <TextField
          id={tradeInFieldId('color', index)}
          label={`Cor${suffix}`}
          value={draft.color}
          placeholder="Ex.: Preto"
          disabled={disabled}
          onChange={(color) => onChange({ color })}
        />
      </div>
      {draft.adjustments.length > 0 && (
        <p className="text-xs app-text-secondary">Ajustes da simulação: {describeTradeInAdjustments(draft.adjustments)}</p>
      )}
    </div>
  );
};

interface TradeInFieldsProps {
  tradeIns: TradeInDraft[];
  errors: PaymentFieldErrors;
  disabled: boolean;
  onUpdate: (index: number, changes: Partial<TradeInDraft>) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}

const TradeInFields: React.FC<TradeInFieldsProps> = ({ tradeIns, errors, disabled, onUpdate, onRemove, onAdd }) => {
  const lastFilled = !!tradeIns[tradeIns.length - 1]?.model.trim();
  const canAddMore = tradeIns.length < SIMULATOR_MAX_TRADE_INS;
  return (
    <fieldset className="space-y-3">
      <legend className="ios-label mb-1">Aparelho na troca</legend>
      {tradeIns.map((draft, index) => (
        <TradeInRow
          key={draft.key}
          draft={draft}
          index={index}
          error={errors[tradeInErrorKey(index)]}
          disabled={disabled}
          onChange={(changes) => onUpdate(index, changes)}
          onRemove={() => onRemove(index)}
        />
      ))}
      {canAddMore && (
        <button
          type="button"
          className="ios-button-secondary inline-flex h-11 items-center gap-1.5 px-3 text-xs"
          onClick={onAdd}
          disabled={disabled || !lastFilled}
          title={lastFilled ? 'Registrar mais um aparelho na troca' : 'Preencha o aparelho acima primeiro'}
        >
          <Plus size={14} aria-hidden="true" />
          Adicionar outra troca
        </button>
      )}
      <p className="text-xs app-text-muted">
        Em "Vender reservado" a troca já vai para o PDV. O aparelho só entra no estoque quando a venda é concluída.
      </p>
    </fieldset>
  );
};

/** Lança o que falta do preço como sinal; depois a pessoa escolhe a forma (cartão parcelado, Pix, Devedor…). */
const PayRemainingButton: React.FC<{ amount: number; disabled: boolean; onClick: () => void }> = ({ amount, disabled, onClick }) => {
  if (amount <= 0) return null;
  return (
    <button
      type="button"
      className="ios-button-secondary ml-2 inline-flex h-9 items-center gap-1.5 px-3 text-xs"
      onClick={onClick}
      disabled={disabled}
      title="Lançar o restante do valor como sinal; depois escolha a forma (cartão parcelado, Pix, Devedor…)"
    >
      Pagar o restante · {formatCurrencyBRL(amount)}
    </button>
  );
};

interface ReservationPaymentFieldsProps {
  deposits: DepositDraft[];
  tradeIns: TradeInDraft[];
  errors: PaymentFieldErrors;
  sellPrice?: number | null;
  cardFeeSettings?: CardFeeSettings;
  disabled?: boolean;
  onDepositsChange: (deposits: DepositDraft[]) => void;
  onTradeInsChange: (tradeIns: TradeInDraft[]) => void;
  onClearError: (...keys: string[]) => void;
}

export const ReservationPaymentFields: React.FC<ReservationPaymentFieldsProps> = ({
  deposits,
  tradeIns,
  errors,
  sellPrice,
  cardFeeSettings = DEFAULT_CARD_FEE_SETTINGS,
  disabled = false,
  onDepositsChange,
  onTradeInsChange,
  onClearError,
}) => {
  const updateDeposit = (index: number, changes: Partial<DepositDraft>) => {
    onDepositsChange(deposits.map((draft, position) => (position === index ? { ...draft, ...changes } : draft)));
    onClearError(amountErrorKey(index), methodErrorKey(index), debtErrorKey(index));
  };

  const removeDeposit = (index: number) => {
    onDepositsChange(deposits.filter((_, position) => position !== index));
    onClearError(amountErrorKey(index), methodErrorKey(index), debtErrorKey(index));
  };

  const updateTradeIn = (index: number, changes: Partial<TradeInDraft>) => {
    onTradeInsChange(tradeIns.map((draft, position) => (position === index ? { ...draft, ...changes } : draft)));
    onClearError(tradeInErrorKey(index));
  };

  // Os erros são por posição: remover uma linha desloca as seguintes.
  const removeTradeIn = (index: number) => {
    onTradeInsChange(tradeIns.filter((_, position) => position !== index));
    onClearError(...tradeIns.map((_, position) => tradeInErrorKey(position)));
  };

  const parts = depositPartsFromDrafts(deposits, cardFeeSettings);
  const parsedTradeIn = tradeInFromDrafts(tradeIns);
  const price = typeof sellPrice === 'number' && sellPrice > 0 ? sellPrice : 0;
  const showBalance = price > 0 && (parts.length > 0 || !!parsedTradeIn?.value);
  const lastDepositFilled = !!parseDraftAmount(deposits[deposits.length - 1]?.amount ?? '');
  const unallocated = reservationUnallocatedAmount(price, parts, parsedTradeIn);

  const fillUnallocated = () => onDepositsChange(withUnallocatedAmount(deposits, unallocated));

  return (
    <div className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="sr-only">Sinais da reserva</legend>
        {deposits.map((draft, index) => (
          <DepositRow
            key={draft.key}
            draft={draft}
            index={index}
            amountError={errors[amountErrorKey(index)]}
            methodError={errors[methodErrorKey(index)]}
            debtError={errors[debtErrorKey(index)]}
            settings={cardFeeSettings}
            disabled={disabled}
            onChange={(changes) => updateDeposit(index, changes)}
            onRemove={() => removeDeposit(index)}
          />
        ))}
        <button
          type="button"
          className="ios-button-secondary inline-flex h-9 items-center gap-1.5 px-3 text-xs"
          onClick={() => onDepositsChange([...deposits, emptyDepositDraft()])}
          disabled={disabled || !lastDepositFilled}
          title={lastDepositFilled ? 'Registrar mais um sinal em outra forma de pagamento' : 'Preencha o sinal acima primeiro'}
        >
          <Plus size={14} aria-hidden="true" />
          Adicionar outro sinal
        </button>
        <PayRemainingButton amount={unallocated} disabled={disabled} onClick={fillUnallocated} />
      </fieldset>

      <TradeInFields
        tradeIns={tradeIns}
        errors={errors}
        disabled={disabled}
        onUpdate={updateTradeIn}
        onRemove={removeTradeIn}
        onAdd={() => onTradeInsChange([...tradeIns, emptyTradeInDraft()])}
      />

      {showBalance && <PaymentBalance price={price} parts={parts} tradeIn={parsedTradeIn} />}
    </div>
  );
};

export default ReservationPaymentFields;
