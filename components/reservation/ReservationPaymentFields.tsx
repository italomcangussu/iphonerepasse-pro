import React from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { formatCurrencyBRL, parseCurrencyBRL } from '../../utils/inputMasks';
import type { ReservationDepositPart, ReservationTradeIn, ReservationTradeInAdjustment, ReservationTradeInItem, StockReservation } from '../../types';
import { reservationRemainingAmount, sumDepositParts } from '../../lib/reservationDeposits';
import { buildReservationTradeIn, reservationTradeInItems } from '../../lib/reservationTradeIn';
import { SIMULATOR_MAX_TRADE_INS } from '../../utils/simulator';

/** Um sinal como o usuário digita: valor com máscara de moeda e a forma escolhida. */
export interface DepositDraft {
  key: string;
  amount: string;
  method: string;
}

/** Um aparelho da troca como o usuário digita; os ajustes vêm da simulação e só acompanham. */
export interface TradeInDraft {
  key: string;
  model: string;
  capacity: string;
  color: string;
  value: string;
  adjustments: ReservationTradeInAdjustment[];
}

export type PaymentFieldErrors = Partial<Record<string, string>>;

const DEPOSIT_METHODS = ['Pix', 'Dinheiro', 'Cartão', 'Cartão Débito', 'Outro'];

let draftSequence = 0;
const nextDraftKey = () => `draft-${++draftSequence}`;

export const emptyDepositDraft = (): DepositDraft => ({ key: nextDraftKey(), amount: '', method: '' });

// Hidrata já formatado (R$ 200,00): o parse do campo é em centavos, então
// um valor cru como "200" seria relido como R$ 2,00 ao salvar a edição.
const formatDraftAmount = (amount: number | null | undefined) =>
  typeof amount === 'number' && amount > 0 ? formatCurrencyBRL(amount) : '';

export const depositDraftsFromReservation = (reservation?: StockReservation | null): DepositDraft[] => {
  const parts = reservation?.depositParts?.length
    ? reservation.depositParts
    : [{ amount: reservation?.depositAmount ?? 0, method: reservation?.depositPaymentMethod || '' }];
  return parts.map((part) => ({ key: nextDraftKey(), amount: formatDraftAmount(part.amount), method: part.method || '' }));
};

export const emptyTradeInDraft = (): TradeInDraft => ({
  key: nextDraftKey(), model: '', capacity: '', color: '', value: '', adjustments: [],
});

const tradeInDraftFromItem = (item: ReservationTradeInItem): TradeInDraft => ({
  key: nextDraftKey(),
  model: item.model,
  capacity: item.capacity || '',
  color: item.color || '',
  value: formatDraftAmount(item.value),
  adjustments: item.adjustments ?? [],
});

/** Sempre ao menos uma linha, para a troca poder ser digitada à mão. */
export const tradeInDraftsFrom = (tradeIn?: ReservationTradeIn | null): TradeInDraft[] => {
  const drafts = reservationTradeInItems(tradeIn).map(tradeInDraftFromItem);
  return drafts.length > 0 ? drafts : [emptyTradeInDraft()];
};

const parseDraftAmount = (value: string): number | null => {
  if (!value.trim()) return null;
  const parsed = parseCurrencyBRL(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export const amountFieldId = (index: number) => (index === 0 ? 'reservation-deposit-amount' : `reservation-deposit-amount-${index + 1}`);
export const methodFieldId = (index: number) => (index === 0 ? 'reservation-deposit-method' : `reservation-deposit-method-${index + 1}`);
const amountErrorKey = (index: number) => `amount:${index}`;
const methodErrorKey = (index: number) => `method:${index}`;

/** Sinais preenchidos (sem os vazios) — o que é salvo e o que entra na mensagem. */
export const depositPartsFromDrafts = (drafts: DepositDraft[]): ReservationDepositPart[] =>
  drafts
    .map((draft) => ({ amount: parseDraftAmount(draft.amount) ?? 0, method: draft.method.trim() }))
    .filter((part) => Number.isFinite(part.amount) && part.amount > 0);

const tradeInItemFromDraft = (draft: TradeInDraft): ReservationTradeInItem => {
  const capacity = draft.capacity.trim();
  const color = draft.color.trim();
  return {
    model: draft.model.trim(),
    value: parseDraftAmount(draft.value) ?? 0,
    ...(capacity && { capacity }),
    ...(color && { color }),
    ...(draft.adjustments.length > 0 && { adjustments: draft.adjustments }),
  };
};

export const tradeInFromDrafts = (drafts: TradeInDraft[]): ReservationTradeIn | null =>
  buildReservationTradeIn(drafts.map(tradeInItemFromDraft).filter((item) => item.model));

const tradeInFieldId = (field: 'description' | 'capacity' | 'color' | 'value', index: number) =>
  `reservation-trade-in-${field}${index === 0 ? '' : `-${index + 1}`}`;
const tradeInErrorKey = (index: number) => `tradeIn:${index}`;
const isTradeInMissingModel = (draft: TradeInDraft) =>
  !draft.model.trim() && Boolean(draft.value.trim() || draft.capacity.trim() || draft.color.trim());

/** Erros por campo e o id do primeiro campo inválido, para levar o foco até ele. */
export const validatePaymentDrafts = (
  drafts: DepositDraft[],
  tradeIns: TradeInDraft[]
): { errors: PaymentFieldErrors; firstInvalidId: string | null } => {
  const errors: PaymentFieldErrors = {};
  let firstInvalidId: string | null = null;
  const flag = (key: string, id: string, message: string) => {
    errors[key] = message;
    firstInvalidId = firstInvalidId ?? id;
  };

  drafts.forEach((draft, index) => {
    const amount = parseDraftAmount(draft.amount);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      flag(amountErrorKey(index), amountFieldId(index), 'Informe um valor de sinal válido.');
    } else if (amount !== null && amount > 0 && !draft.method.trim()) {
      flag(methodErrorKey(index), methodFieldId(index), 'Informe a forma do sinal.');
    }
  });

  tradeIns.forEach((draft, index) => {
    if (isTradeInMissingModel(draft)) {
      flag(tradeInErrorKey(index), tradeInFieldId('description', index), 'Informe o aparelho da troca.');
    }
  });

  return { errors, firstInvalidId };
};

const FieldError = ({ id, children }: { id: string; children: string }) => (
  <p id={id} role="alert" aria-label={children} className="mt-1 flex items-start gap-1.5 text-ios-footnote font-medium text-red-600 dark:text-red-400">
    <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

// Máscara em centavos ao digitar (2-0-0 → R$ 2,00): a vírgula fica sempre
// visível, então o valor salvo é o valor exibido.
const maskCurrency = (value: string) => (/\d/.test(value) ? formatCurrencyBRL(parseCurrencyBRL(value)) : '');

const depositLabel = (index: number) => (index === 0 ? 'Sinal' : `Sinal ${index + 1}`);
const depositMethodLabel = (index: number) => (index === 0 ? 'Forma do sinal' : `Forma do sinal ${index + 1}`);
const errorIdFor = (fieldId: string, error?: string) => (error ? `${fieldId}-error` : undefined);

interface DepositRowProps {
  draft: DepositDraft;
  index: number;
  amountError?: string;
  methodError?: string;
  disabled: boolean;
  onChange: (changes: Partial<DepositDraft>) => void;
  onRemove: () => void;
}

const DepositRow: React.FC<DepositRowProps> = ({ draft, index, amountError, methodError, disabled, onChange, onRemove }) => {
  const label = depositLabel(index);
  const amountId = amountFieldId(index);
  const methodId = methodFieldId(index);
  const hasAmount = (parseDraftAmount(draft.amount) ?? 0) > 0;
  return (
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
          {DEPOSIT_METHODS.map((method) => <option key={method} value={method}>{method}</option>)}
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

const describeAdjustments = (adjustments: ReservationTradeInAdjustment[]) =>
  adjustments.map(({ label, amount }) => `${label} (${amount < 0 ? '− ' : '+ '}${formatCurrencyBRL(Math.abs(amount))})`).join(' · ');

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
        <p className="text-xs app-text-secondary">Ajustes da simulação: {describeAdjustments(draft.adjustments)}</p>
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

const BalanceLine: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex justify-between gap-2"><dt className="app-text-muted">{label}</dt><dd className="app-text-primary">{value}</dd></div>
);

interface PaymentBalanceProps {
  price: number;
  parts: ReservationDepositPart[];
  tradeIn: ReservationTradeIn | null;
}

const PaymentBalance: React.FC<PaymentBalanceProps> = ({ price, parts, tradeIn }) => (
  <dl className="rounded-ios-lg border app-border app-surface-soft p-3 text-sm space-y-1" aria-label="Resumo do pagamento">
    <BalanceLine label="Valor do aparelho" value={formatCurrencyBRL(price)} />
    {parts.length > 0 && <BalanceLine label="Sinais" value={`− ${formatCurrencyBRL(sumDepositParts(parts))}`} />}
    {!!tradeIn?.value && <BalanceLine label="Troca" value={`− ${formatCurrencyBRL(tradeIn.value)}`} />}
    <div className="flex justify-between gap-2 border-t app-border pt-1 font-semibold">
      <dt className="app-text-primary">Falta pagar</dt>
      <dd className="app-text-primary">{formatCurrencyBRL(reservationRemainingAmount(price, parts, tradeIn))}</dd>
    </div>
  </dl>
);

interface ReservationPaymentFieldsProps {
  deposits: DepositDraft[];
  tradeIns: TradeInDraft[];
  errors: PaymentFieldErrors;
  sellPrice?: number | null;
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
  disabled = false,
  onDepositsChange,
  onTradeInsChange,
  onClearError,
}) => {
  const updateDeposit = (index: number, changes: Partial<DepositDraft>) => {
    onDepositsChange(deposits.map((draft, position) => (position === index ? { ...draft, ...changes } : draft)));
    onClearError(amountErrorKey(index), methodErrorKey(index));
  };

  const removeDeposit = (index: number) => {
    onDepositsChange(deposits.filter((_, position) => position !== index));
    onClearError(amountErrorKey(index), methodErrorKey(index));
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

  const parts = depositPartsFromDrafts(deposits);
  const parsedTradeIn = tradeInFromDrafts(tradeIns);
  const price = typeof sellPrice === 'number' && sellPrice > 0 ? sellPrice : 0;
  const showBalance = price > 0 && (parts.length > 0 || !!parsedTradeIn?.value);
  const lastDepositFilled = !!parseDraftAmount(deposits[deposits.length - 1]?.amount ?? '');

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
