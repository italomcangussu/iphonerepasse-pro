import {
  Condition,
  DeviceType,
  StockStatus,
  WarrantyType,
  type ReservationTradeInItem,
  type StockItem,
  type StockReservation
} from '../../types';
import { describeTradeInAdjustments, reservationTradeInItems } from '../../lib/reservationTradeIn';
import { newId } from '../../utils/id';
import { formatCapacityGb, parseCapacityToGb } from '../inventory/inventoryViewModel';

/** Troca da venda; a marca diz de qual reserva ela veio e se ainda falta cadastrar o aparelho. */
export type PdvTradeInItem = StockItem & {
  reservationTradeIn?: { reservationId: string; pending: boolean };
};

const CAPACITY_IN_TEXT = /\b\d+(?:[.,]\d+)?\s?(?:GB|TB)\b/i;

const normalizeCapacity = (capacity: string | undefined): string | undefined => {
  const gb = parseCapacityToGb(capacity);
  return gb > 0 ? formatCapacityGb(gb) : undefined;
};

/** Troca digitada num campo só ("iPhone 11 64GB Preto") é separada em modelo, capacidade e cor. */
const splitDeviceText = ({ model, capacity, color }: ReservationTradeInItem) => {
  const capacityInModel = capacity ? null : CAPACITY_IN_TEXT.exec(model);
  if (!capacityInModel) return { model, capacity, color };
  const before = model.slice(0, capacityInModel.index).trim();
  const after = model.slice(capacityInModel.index + capacityInModel[0].length).trim();
  if (!before) return { model, capacity: capacityInModel[0], color };
  return { model: before, capacity: capacityInModel[0], color: color || after };
};

const inferDeviceType = (model: string): DeviceType => {
  if (/ipad/i.test(model)) return DeviceType.IPAD;
  if (/macbook|imac|mac mini/i.test(model)) return DeviceType.MACBOOK;
  if (/watch/i.test(model)) return DeviceType.WATCH;
  return DeviceType.IPHONE;
};

const toPdvTradeIn = (item: ReservationTradeInItem, reservationId: string, storeId: string, now: Date): PdvTradeInItem => {
  const { model, capacity, color } = splitDeviceText(item);
  const normalizedCapacity = normalizeCapacity(capacity);
  const observations = describeTradeInAdjustments(item.adjustments ?? []);
  return {
    id: newId('stk'),
    type: inferDeviceType(model),
    model,
    color: color || '',
    capacity: normalizedCapacity ?? '',
    imei: '',
    condition: Condition.USED,
    status: StockStatus.PREPARATION,
    storeId,
    purchasePrice: item.value,
    sellPrice: 0,
    maxDiscount: 0,
    warrantyType: WarrantyType.STORE,
    notes: observations,
    observations,
    costs: [],
    photos: [],
    entryDate: now.toISOString(),
    reservationTradeIn: { reservationId, pending: true }
  };
};

/** Pré-trade-in da reserva pronto para o rascunho do PDV; nada é gravado no estoque aqui. */
export const buildReservationTradeIns = (
  reservation: StockReservation | null | undefined,
  storeId: string,
  now = new Date()
): PdvTradeInItem[] =>
  reservation
    ? reservationTradeInItems(reservation.tradeIn).map((item) => toPdvTradeIn(item, reservation.id, storeId, now))
    : [];

export const withoutReservationTradeIns = (tradeIns: PdvTradeInItem[], reservationId: string | null | undefined) =>
  reservationId
    ? tradeIns.filter((tradeIn) => tradeIn.reservationTradeIn?.reservationId !== reservationId)
    : tradeIns;

/** Só fica a troca cuja reserva segue ativa num aparelho do carrinho. */
export const keepActiveReservationTradeIns = (tradeIns: PdvTradeInItem[], cartItems: StockItem[]) => {
  const activeIds = new Set(cartItems.flatMap(({ reservation }) => (reservation?.status === 'active' ? [reservation.id] : [])));
  return tradeIns.filter(({ reservationTradeIn }) => !reservationTradeIn || activeIds.has(reservationTradeIn.reservationId));
};

export const isReservationTradeInIncomplete = ({ reservationTradeIn, purchasePrice }: PdvTradeInItem): boolean =>
  !!reservationTradeIn && (reservationTradeIn.pending || !(Number(purchasePrice) > 0));

/** Salvar o formulário completa a troca da reserva sem perder o vínculo com ela. */
export const upsertTradeIn = (tradeIns: PdvTradeInItem[], item: StockItem): PdvTradeInItem[] => {
  const existing = tradeIns.find(({ id }) => id === item.id);
  if (!existing) return [...tradeIns, item];
  const reservationTradeIn = existing.reservationTradeIn && { ...existing.reservationTradeIn, pending: false };
  return tradeIns.map((tradeIn) => (tradeIn.id === item.id ? { ...item, ...(reservationTradeIn && { reservationTradeIn }) } : tradeIn));
};

export const toStockItem = ({ reservationTradeIn: _origin, ...item }: PdvTradeInItem): StockItem => item;

/** Campos que a reserva já sabe; o que falta fica no padrão do formulário. */
export const tradeInFormPrefill = (tradeIn: PdvTradeInItem): Partial<StockItem> => {
  const { capacity, ...item } = toStockItem(tradeIn);
  return capacity ? { ...item, capacity } : item;
};
