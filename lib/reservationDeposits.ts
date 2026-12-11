import type { CardBrand, PaymentMethod, ReservationDepositPart, ReservationTradeIn, StockReservation, StockReservationInput } from '../types';
import { CARD_BRANDS, getCardBrandLabel } from '../utils/cardFees';
import { buildReservationTradeIn, parseReservationTradeInItems } from './reservationTradeIn';

const toAmount = (value: unknown): number => {
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
};

const optionalNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const optionalText = (value: unknown): string | undefined => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed || undefined;
};

const optionalBrand = (value: unknown): CardBrand | undefined =>
  CARD_BRANDS.includes(value as CardBrand) ? (value as CardBrand) : undefined;

/** Parte em Devedor: o cliente fica devendo; não entra no caixa nem tem estorno. */
export const isDebtDepositPart = (part: Pick<ReservationDepositPart, 'method'>): boolean => part.method === 'Devedor';

/** Campos de cartão e de dívida do sinal, sem chaves vazias. */
const paymentDetailsOf = (part: Record<string, unknown>): Partial<ReservationDepositPart> => {
  const details: Partial<ReservationDepositPart> = {
    cardBrand: optionalBrand(part.cardBrand),
    installments: optionalNumber(part.installments),
    customerAmount: optionalNumber(part.customerAmount),
    feeRate: optionalNumber(part.feeRate),
    feeAmount: optionalNumber(part.feeAmount),
    debtDueDate: optionalText(part.debtDueDate),
    debtInstallments: optionalNumber(part.debtInstallments),
    debtNotes: optionalText(part.debtNotes),
  };
  return Object.fromEntries(Object.entries(details).filter(([, value]) => value !== undefined));
};

/** Lê deposit_parts do banco; reservas antigas sem partes viram um sinal único. */
export const mapDepositPartsFromDb = (row: {
  deposit_parts?: unknown;
  deposit_amount?: unknown;
  deposit_payment_method?: string | null;
  deposit_transaction_id?: string | null;
  deposit_refund_transaction_id?: string | null;
}): ReservationDepositPart[] => {
  if (Array.isArray(row.deposit_parts) && row.deposit_parts.length > 0) {
    return row.deposit_parts.map((part: any) => ({
      amount: toAmount(part?.amount),
      method: String(part?.method || ''),
      transactionId: part?.transactionId || null,
      refundTransactionId: part?.refundTransactionId || null,
      ...paymentDetailsOf(part ?? {}),
    }));
  }
  const amount = toAmount(row.deposit_amount);
  if (amount <= 0) return [];
  return [{
    amount,
    method: row.deposit_payment_method || '',
    transactionId: row.deposit_transaction_id || null,
    refundTransactionId: row.deposit_refund_transaction_id || null,
  }];
};

export const mapTradeInFromDb = (raw: unknown): ReservationTradeIn | null => {
  if (!raw || typeof raw !== 'object') return null;
  const tradeIn = raw as { description?: unknown; value?: unknown; items?: unknown };
  const description = String(tradeIn.description || '').trim();
  if (!description) return null;
  const items = parseReservationTradeInItems(tradeIn.items);
  return { description, value: toAmount(tradeIn.value), ...(items.length > 0 && { items }) };
};

/** Sinais informados na tela, sem os zerados; aceita o formato antigo de sinal único. */
export const resolveInputDepositParts = (input: StockReservationInput): ReservationDepositPart[] => {
  const parts = input.depositParts
    ?? [{ amount: toAmount(input.depositAmount), method: input.depositPaymentMethod || '' }];
  return parts
    .map((part) => ({
      ...paymentDetailsOf(part as unknown as Record<string, unknown>),
      amount: Number(part.amount),
      method: (part.method || '').trim(),
    }))
    .filter((part) => part.amount !== 0);
};

export const assertValidDepositParts = (parts: ReservationDepositPart[]) => {
  for (const part of parts) {
    if (!Number.isFinite(part.amount) || part.amount < 0) throw new Error('Valor do sinal inválido.');
    if (!part.method) throw new Error('Informe a forma do sinal.');
  }
};

export const sumDepositParts = (parts: ReservationDepositPart[]): number =>
  parts.reduce((total, part) => total + toAmount(part.amount), 0);

/** Só o que o cliente já pagou (sem a parte em Devedor): é o `deposit_amount` do banco. */
export const paidDepositParts = (parts: ReservationDepositPart[]): ReservationDepositPart[] =>
  parts.filter((part) => !isDebtDepositPart(part));

export const sumPaidDepositParts = (parts: ReservationDepositPart[]): number =>
  sumDepositParts(paidDepositParts(parts));

/** Total e forma principal gravados na reserva, como o banco calcula. */
export const depositSummaryOf = (parts: ReservationDepositPart[]) => {
  const paid = paidDepositParts(parts);
  return {
    depositAmount: paid.length > 0 ? sumDepositParts(paid) : null,
    depositPaymentMethod: paid[0]?.method || null,
  };
};

const formatInstallments = (part: ReservationDepositPart) =>
  part.installments && part.installments > 1 ? ` ${part.installments}x` : ' à vista';

/** Rótulo da forma para quem lê: "Cartão Visa / Master 10x", "fica devendo". */
export const describeDepositMethod = (part: ReservationDepositPart): string => {
  if (part.method === 'Cartão') {
    const brand = part.cardBrand === 'link' ? 'Link de pagamento' : `Cartão ${getCardBrandLabel(part.cardBrand ?? 'visa_master')}`;
    return `${brand}${formatInstallments(part)}`;
  }
  if (isDebtDepositPart(part)) return 'fica devendo';
  return part.method;
};

export const normalizeTradeIn = (tradeIn: ReservationTradeIn | null | undefined): ReservationTradeIn | null => {
  const items = parseReservationTradeInItems(tradeIn?.items);
  if (items.some((item) => item.value < 0)) throw new Error('Valor da troca inválido.');
  if (items.length > 0) return buildReservationTradeIn(items);

  const description = tradeIn?.description?.trim() || '';
  const value = toAmount(tradeIn?.value);
  if (!description && value === 0) return null;
  if (!description) throw new Error('Informe o aparelho da troca.');
  if (value < 0) throw new Error('Valor da troca inválido.');
  return { description, value };
};

/** Todos os lançamentos do financeiro que pertencem aos sinais da reserva. */
export const reservationDepositTransactionIds = (reservation: StockReservation | null | undefined): string[] => {
  if (!reservation) return [];
  const ids = [
    reservation.depositTransactionId,
    reservation.depositRefundTransactionId,
    ...(reservation.depositParts ?? []).flatMap((part) => [part.transactionId, part.refundTransactionId]),
  ];
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
};

/** Quanto falta o cliente pagar: preço menos os sinais pagos e o valor dado pela troca (Devedor ainda é devido). */
export const reservationRemainingAmount = (
  price: number,
  parts: ReservationDepositPart[],
  tradeIn: ReservationTradeIn | null | undefined
): number => Math.max(0, price - sumPaidDepositParts(parts) - toAmount(tradeIn?.value));

/** Quanto do preço ainda não foi distribuído entre sinais (inclusive Devedor) e troca. */
export const reservationUnallocatedAmount = (
  price: number,
  parts: ReservationDepositPart[],
  tradeIn: ReservationTradeIn | null | undefined
): number => Math.max(0, Math.round((price - sumDepositParts(parts) - toAmount(tradeIn?.value)) * 100) / 100);

const sumOf = (parts: ReservationDepositPart[], pick: (part: ReservationDepositPart) => number) =>
  Math.round(parts.reduce((total, part) => total + pick(part), 0) * 100) / 100;

/** Detalhes de cartão só quando há um sinal pago, em cartão: com vários, o PDV mostra a soma. */
const singleCardDetails = (paid: ReservationDepositPart[]): Partial<PaymentMethod> => {
  const [only] = paid;
  if (paid.length !== 1 || only.method !== 'Cartão') return {};
  return { installments: only.installments ?? 1, cardBrand: only.cardBrand ?? 'visa_master', feeRate: only.feeRate };
};

const RESERVATION_DEPOSIT_PAYMENT_TYPES = new Set<string>(['Pix', 'Dinheiro', 'Cartão', 'Cartão Débito']);

/**
 * "Sinal já pago" que o PDV recebe ao vender o aparelho reservado: um pagamento com o total pago
 * (é o que `pdv_apply_reservation_deposit_payments` valida), com o acréscimo do cartão somado.
 * `null` quando não há sinal pago ou a forma principal não existe no PDV (ex.: 'Outro' legado).
 */
export const buildReservationDepositPayment = (reservation: StockReservation | null | undefined): PaymentMethod | null => {
  if (!reservation?.id || !reservation.depositTransactionId) return null;
  const amount = toAmount(reservation.depositAmount);
  const type = reservation.depositPaymentMethod || '';
  if (amount <= 0 || !RESERVATION_DEPOSIT_PAYMENT_TYPES.has(type)) return null;

  const parts = reservation.depositParts?.length
    ? paidDepositParts(reservation.depositParts)
    : [{ amount, method: type }];
  const feeAmount = sumOf(parts, (part) => toAmount(part.feeAmount));
  return {
    type: type as PaymentMethod['type'],
    amount,
    account: type === 'Dinheiro' ? 'Cofre' : 'Conta Bancária',
    source: 'reservation_deposit',
    reservationId: reservation.id,
    reservationDepositTransactionId: reservation.depositTransactionId,
    ...(feeAmount > 0 && {
      customerAmount: sumOf(parts, (part) => toAmount(part.customerAmount) || toAmount(part.amount)),
      feeAmount,
    }),
    ...singleCardDetails(parts),
  };
};

/** Partes em Devedor viram pagamentos "Devedor" comuns do PDV: a dívida nasce na venda. */
export const buildReservationDebtPayments = (reservation: StockReservation | null | undefined): PaymentMethod[] =>
  (reservation?.depositParts ?? [])
    .filter((part) => isDebtDepositPart(part) && toAmount(part.amount) > 0)
    .map((part) => ({
      type: 'Devedor' as const,
      amount: toAmount(part.amount),
      debtInstallments: part.debtInstallments ?? 1,
      ...(part.debtDueDate && { debtDueDate: part.debtDueDate }),
      ...(part.debtNotes && { debtNotes: part.debtNotes }),
    }));
