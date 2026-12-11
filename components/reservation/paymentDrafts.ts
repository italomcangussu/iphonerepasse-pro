import type {
  CardBrand,
  CardFeeSettings,
  ReservationDepositPart,
  ReservationTradeIn,
  ReservationTradeInAdjustment,
  ReservationTradeInItem,
  StockReservation,
} from '../../types';
import { formatCurrencyBRL, parseCurrencyBRL } from '../../utils/inputMasks';
import { buildReservationTradeIn, reservationTradeInItems } from '../../lib/reservationTradeIn';
import { DEFAULT_CARD_FEE_SETTINGS, calculateCardCharge, getCardInstallmentsMax, getCardRate } from '../../utils/cardFees';

// Rascunhos do pagamento da reserva (sinais e trocas) e a conversão para o que é salvo.
/**
 * Um sinal como o usuário digita: valor com máscara de moeda e a forma escolhida.
 * Cartão leva bandeira e parcelas; Devedor leva as parcelas e o 1º vencimento da dívida.
 */
export interface DepositDraft {
  key: string;
  amount: string;
  method: string;
  cardBrand: CardBrand;
  installments: number;
  debtInstallments: string;
  debtDueDate: string;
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

/** As formas do PDV. 'Outro' só aparece em reserva antiga que já usava. */
const DEPOSIT_METHODS: Array<{ value: string; label: string }> = [
  { value: 'Pix', label: 'Pix' },
  { value: 'Dinheiro', label: 'Dinheiro' },
  { value: 'Cartão', label: 'Cartão de crédito' },
  { value: 'Cartão Débito', label: 'Cartão de débito' },
  { value: 'Devedor', label: 'Devedor (fica devendo)' },
];
const LEGACY_METHOD = { value: 'Outro', label: 'Outro' };

export const methodOptionsFor = (current: string) =>
  current === LEGACY_METHOD.value ? [...DEPOSIT_METHODS, LEGACY_METHOD] : DEPOSIT_METHODS;

let draftSequence = 0;
const nextDraftKey = () => `draft-${++draftSequence}`;

export const emptyDepositDraft = (amount = ''): DepositDraft => ({
  key: nextDraftKey(), amount, method: '', cardBrand: 'visa_master', installments: 1, debtInstallments: '1', debtDueDate: '',
});

// Hidrata já formatado (R$ 200,00): o parse do campo é em centavos, então
// um valor cru como "200" seria relido como R$ 2,00 ao salvar a edição.
const formatDraftAmount = (amount: number | null | undefined) =>
  typeof amount === 'number' && amount > 0 ? formatCurrencyBRL(amount) : '';

export const depositDraftsFromReservation = (reservation?: StockReservation | null): DepositDraft[] => {
  const parts = reservation?.depositParts?.length
    ? reservation.depositParts
    : [{ amount: reservation?.depositAmount ?? 0, method: reservation?.depositPaymentMethod || '' }];
  return parts.map((part: ReservationDepositPart) => ({
    ...emptyDepositDraft(formatDraftAmount(part.amount)),
    method: part.method || '',
    cardBrand: part.cardBrand ?? 'visa_master',
    installments: part.installments ?? 1,
    debtInstallments: String(part.debtInstallments ?? 1),
    debtDueDate: part.debtDueDate ?? '',
  }));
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

export const parseDraftAmount = (value: string): number | null => {
  if (!value.trim()) return null;
  const parsed = parseCurrencyBRL(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export const amountFieldId = (index: number) => (index === 0 ? 'reservation-deposit-amount' : `reservation-deposit-amount-${index + 1}`);
export const methodFieldId = (index: number) => (index === 0 ? 'reservation-deposit-method' : `reservation-deposit-method-${index + 1}`);
export const debtInstallmentsFieldId = (index: number) => `reservation-deposit-debt-installments-${index + 1}`;
export const amountErrorKey = (index: number) => `amount:${index}`;
export const methodErrorKey = (index: number) => `method:${index}`;
export const debtErrorKey = (index: number) => `debt:${index}`;

/** Acréscimo que o cliente paga no crédito (bandeira + parcelas) ou no débito, como no PDV. */
export const cardChargeForDraft = (draft: DepositDraft, amount: number, settings: CardFeeSettings) => {
  if (draft.method === 'Cartão') {
    const installments = Math.min(draft.installments, getCardInstallmentsMax(draft.cardBrand));
    return calculateCardCharge(amount, getCardRate(settings, draft.cardBrand, installments), installments);
  }
  if (draft.method === 'Cartão Débito') return calculateCardCharge(amount, settings.debitRate, 1);
  return null;
};

const paymentDetailsFromDraft = (draft: DepositDraft, amount: number, settings: CardFeeSettings): Partial<ReservationDepositPart> => {
  if (draft.method === 'Devedor') {
    return {
      debtInstallments: Math.max(1, Math.trunc(Number(draft.debtInstallments) || 1)),
      ...(draft.debtDueDate && { debtDueDate: draft.debtDueDate }),
    };
  }
  const charge = cardChargeForDraft(draft, amount, settings);
  if (!charge) return {};
  return {
    ...(draft.method === 'Cartão' && { cardBrand: draft.cardBrand, installments: charge.installments }),
    customerAmount: charge.customerAmount,
    feeRate: charge.feeRate,
    feeAmount: charge.feeAmount,
  };
};

/** Sinais preenchidos (sem os vazios) — o que é salvo e o que entra na mensagem. */
export const depositPartsFromDrafts = (
  drafts: DepositDraft[],
  settings: CardFeeSettings = DEFAULT_CARD_FEE_SETTINGS
): ReservationDepositPart[] =>
  drafts
    .map((draft) => {
      const amount = parseDraftAmount(draft.amount) ?? 0;
      const method = draft.method.trim();
      return { amount, method, ...(Number.isFinite(amount) && amount > 0 ? paymentDetailsFromDraft(draft, amount, settings) : {}) };
    })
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

export const tradeInFieldId = (field: 'description' | 'capacity' | 'color' | 'value', index: number) =>
  `reservation-trade-in-${field}${index === 0 ? '' : `-${index + 1}`}`;
export const tradeInErrorKey = (index: number) => `tradeIn:${index}`;
const isTradeInMissingModel = (draft: TradeInDraft) =>
  !draft.model.trim() && Boolean(draft.value.trim() || draft.capacity.trim() || draft.color.trim());

/** O primeiro problema de um sinal: valor inválido, sem forma, ou Devedor sem parcelas. */
const depositDraftIssue = (draft: DepositDraft, index: number): { key: string; fieldId: string; message: string } | null => {
  const amount = parseDraftAmount(draft.amount);
  if (amount === null) return null;
  if (!Number.isFinite(amount) || amount < 0) {
    return { key: amountErrorKey(index), fieldId: amountFieldId(index), message: 'Informe um valor de sinal válido.' };
  }
  if (amount === 0) return null;
  if (!draft.method.trim()) return { key: methodErrorKey(index), fieldId: methodFieldId(index), message: 'Informe a forma do sinal.' };
  if (draft.method === 'Devedor' && !(Number(draft.debtInstallments) >= 1)) {
    return { key: debtErrorKey(index), fieldId: debtInstallmentsFieldId(index), message: 'Informe ao menos 1 parcela.' };
  }
  return null;
};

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
    const issue = depositDraftIssue(draft, index);
    if (issue) flag(issue.key, issue.fieldId, issue.message);
  });

  tradeIns.forEach((draft, index) => {
    if (isTradeInMissingModel(draft)) {
      flag(tradeInErrorKey(index), tradeInFieldId('description', index), 'Informe o aparelho da troca.');
    }
  });

  return { errors, firstInvalidId };
};

/**
 * Pagar tudo na reserva: o que falta vai para a última linha vazia ou para um sinal novo,
 * e a forma (ex.: cartão parcelado com acréscimo) é escolhida em seguida.
 */
export const withUnallocatedAmount = (drafts: DepositDraft[], unallocated: number): DepositDraft[] => {
  const amount = formatCurrencyBRL(unallocated);
  const last = drafts[drafts.length - 1];
  if (last && !parseDraftAmount(last.amount)) return [...drafts.slice(0, -1), { ...last, amount }];
  return [...drafts, emptyDepositDraft(amount)];
};
