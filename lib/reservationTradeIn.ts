import type { ReservationTradeIn, ReservationTradeInAdjustment, ReservationTradeInItem } from '../types';
import { formatCurrencyBRL } from '../utils/inputMasks';

/** Um aparelho de troca da simulação, já com o valor final combinado. */
export type SimulatedTradeIn = {
  label: string;
  receivedValue: number;
  model?: string;
  capacity?: string;
  color?: string;
  appliedAdjustments?: { label: string; amountDelta: number }[];
};

type UnknownRecord = Record<string, unknown>;

const toText = (value: unknown): string => String(value ?? '').trim();

const toCents = (value: unknown): number => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0;
};

export const reservationTradeInLabel = ({ model, capacity, color }: ReservationTradeInItem): string =>
  [model, capacity, color].filter(Boolean).join(' ');

export const describeTradeInAdjustments = (adjustments: ReservationTradeInAdjustment[]): string =>
  adjustments.map(({ label, amount }) => `${label} (${amount < 0 ? '− ' : '+ '}${formatCurrencyBRL(Math.abs(amount))})`).join(' · ');

const describeWithValue = (item: ReservationTradeInItem) =>
  `${reservationTradeInLabel(item)} (${formatCurrencyBRL(item.value)})`;

/**
 * Resumo da troca: com vários aparelhos a descrição leva cada um com o próprio
 * valor. `value` é sempre a soma, que abate o saldo e entra na mensagem.
 */
export const buildReservationTradeIn = (items: ReservationTradeInItem[]): ReservationTradeIn | null => {
  if (items.length === 0) return null;
  return {
    description: items.length === 1 ? reservationTradeInLabel(items[0]) : items.map(describeWithValue).join(' + '),
    value: items.reduce((total, item) => total + toCents(item.value), 0) / 100,
    items,
  };
};

const parseAdjustments = (raw: unknown): ReservationTradeInAdjustment[] =>
  (Array.isArray(raw) ? (raw as UnknownRecord[]) : [])
    .map((adjustment) => ({ label: toText(adjustment?.label), amount: toCents(adjustment?.amount) / 100 }))
    .filter((adjustment) => adjustment.label);

const normalizeItem = (raw: UnknownRecord): ReservationTradeInItem => {
  const capacity = toText(raw.capacity);
  const color = toText(raw.color);
  const adjustments = parseAdjustments(raw.adjustments);
  return {
    model: toText(raw.model),
    value: toCents(raw.value) / 100,
    ...(capacity && { capacity }),
    ...(color && { color }),
    ...(adjustments.length > 0 && { adjustments }),
  };
};

/** Aparelhos gravados na reserva, sem os inválidos. */
export const parseReservationTradeInItems = (raw: unknown): ReservationTradeInItem[] =>
  (Array.isArray(raw) ? raw : [])
    .filter((item): item is UnknownRecord => !!item && typeof item === 'object')
    .map(normalizeItem)
    .filter((item) => item.model);

/** Reserva antiga só tem descrição e valor: vira um aparelho só. */
export const reservationTradeInItems = (tradeIn: ReservationTradeIn | null | undefined): ReservationTradeInItem[] => {
  if (!tradeIn) return [];
  if (tradeIn.items?.length) return tradeIn.items;
  return tradeIn.description ? [{ model: tradeIn.description, value: tradeIn.value }] : [];
};

export const reservationTradeInFromSimulation = (tradeIns: SimulatedTradeIn[]): ReservationTradeIn | null =>
  buildReservationTradeIn(tradeIns.map(({ label, receivedValue, model, capacity, color, appliedAdjustments }) =>
    normalizeItem({
      model: model || label,
      capacity,
      color,
      value: receivedValue,
      adjustments: appliedAdjustments?.map((adjustment) => ({ label: adjustment.label, amount: adjustment.amountDelta })),
    })
  ));
