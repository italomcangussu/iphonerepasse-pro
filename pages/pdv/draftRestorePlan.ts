import { Condition, type FinancialAccount, type PaymentMethod, type StockItem } from '../../types';
import { parseDecimalBRL } from '../../utils/inputMasks';
import type { DiscountInputType } from '../../utils/pdvPricing';
import type { ClientRefundMethod } from './buildSalePayload';
import type { StoreWarrantyDays, WarrantyDaysByItem } from './pdvCalculations';
import { sanitizeReservationDepositPayments, type PdvDraft, type ProductConditionFilter } from './pdvDraft';
import { keepActiveReservationTradeIns, type PdvTradeInItem } from './reservationTradeIns';
import { isPdvClientRefundMethod, type ClientPaymentMode } from './summary/clientRefund';

/** Valores a repor na tela; campo ausente = não mexe no estado atual. */
export type DraftRestoreValues = {
  selectedStore?: string;
  selectedSeller?: string;
  selectedClient?: string;
  productConditionFilter?: ProductConditionFilter;
  storeWarrantyDays?: StoreWarrantyDays;
  itemWarrantyDays?: WarrantyDaysByItem;
  payments?: PaymentMethod[];
  commission?: number;
  cartItems?: StockItem[];
  originalSaleId?: string;
  originalSaleDate?: string;
  tradeInItems?: PdvTradeInItem[];
  clientPaymentMode?: ClientPaymentMode;
  clientPaymentAccount?: FinancialAccount;
  clientPaymentMethod?: ClientRefundMethod;
  clientPaymentNotes?: string;
  clientPaymentDueDate?: string;
  discountConfig?: { type: DiscountInputType; value: number };
  negotiatedPrice?: number;
};

export type DraftRestoreSetters = {
  [K in keyof DraftRestoreValues]-?: (value: NonNullable<DraftRestoreValues[K]>) => void;
};

/** Repõe na tela só os campos que o plano trouxe. */
export const applyDraftRestoreValues = (values: DraftRestoreValues, setters: DraftRestoreSetters): void => {
  (Object.keys(values) as Array<keyof DraftRestoreValues>).forEach((key) => {
    const value = values[key];
    if (value === undefined) return;
    (setters[key] as (next: typeof value) => void)(value);
  });
};

export type DraftRestorePlan =
  | { status: 'wait' }
  | {
      status: 'restore';
      values: DraftRestoreValues;
      /** Só existe com carrinho no rascunho: o efeito do carrinho não recalcula o preço negociado. */
      draftLoaded?: boolean;
      warnings: string[];
    };

export type PdvEditState = {
  step: number;
  selectedStore: string;
  selectedSeller: string;
  selectedClient: string;
  hasSelectedProduct: boolean;
  cartCount: number;
  paymentCount: number;
  tradeInCount: number;
  negotiatedPriceInput: string;
};

export const DEPOSIT_REMOVED_WARNING = 'O sinal da reserva não é mais válido (reserva cancelada) e foi removido do rascunho.';
export const TRADE_IN_REMOVED_WARNING = 'A troca da reserva não é mais válida (reserva cancelada) e foi removida do rascunho.';

/** O operador já mexeu na tela antes de o rascunho ser lido: o rascunho é descartado. */
export const hasUserEditedBeforeDraftRestore = (state: PdvEditState): boolean =>
  state.step !== 1 ||
  !!state.selectedStore ||
  !!state.selectedSeller ||
  !!state.selectedClient ||
  state.hasSelectedProduct ||
  state.cartCount > 0 ||
  state.paymentCount > 0 ||
  state.tradeInCount > 0 ||
  state.negotiatedPriceInput !== '';

const isProductCondition = (condition: unknown): condition is ProductConditionFilter =>
  condition === Condition.NEW || condition === Condition.USED;

const isStoreWarrantyDays = (days: unknown): days is StoreWarrantyDays => days === 90 || days === 180 || days === 365;

const draftCartIdsOf = (draft: PdvDraft): string[] => {
  if (Array.isArray(draft.cartItemIds)) return draft.cartItemIds;
  return draft.selectedProductId ? [draft.selectedProductId] : [];
};

const truthyOrUndefined = <T,>(value: T | null | undefined): T | undefined => value || undefined;

const restoreHeader = (draft: PdvDraft): DraftRestoreValues => ({
  selectedStore: truthyOrUndefined(draft.selectedStore),
  selectedSeller: truthyOrUndefined(draft.selectedSeller),
  selectedClient: truthyOrUndefined(draft.selectedClient),
  productConditionFilter: isProductCondition(draft.productConditionFilter) ? draft.productConditionFilter : undefined,
  storeWarrantyDays: isStoreWarrantyDays(draft.storeWarrantyDays) ? draft.storeWarrantyDays : undefined,
  itemWarrantyDays: draft.itemWarrantyDays && typeof draft.itemWarrantyDays === 'object' ? draft.itemWarrantyDays : undefined,
  commission: typeof draft.commission === 'number' ? draft.commission : undefined
});

/** O que o planejamento lê do rascunho e do estoque, e onde junta os avisos. */
type RestoreContext = { draft: PdvDraft; products: StockItem[]; cartIds: string[]; warnings: string[] };

const restorePayments = ({ draft, products, warnings }: RestoreContext): PaymentMethod[] | undefined => {
  if (!Array.isArray(draft.payments)) return undefined;
  // O sinal salvo pode ter sido estornado/retido depois que a reserva foi liberada.
  const { payments, removed } = sanitizeReservationDepositPayments(draft.payments, products);
  if (removed.length > 0) warnings.push(DEPOSIT_REMOVED_WARNING);
  return payments;
};

const restoreTradeIns = ({ draft, products, warnings }: RestoreContext): PdvTradeInItem[] | undefined => {
  if (!Array.isArray(draft.draftTradeIns)) return undefined;
  const valid = keepActiveReservationTradeIns(draft.draftTradeIns, products);
  if (valid.length < draft.draftTradeIns.length) warnings.push(TRADE_IN_REMOVED_WARNING);
  return valid;
};

const restoreClientRefund = (draft: PdvDraft): DraftRestoreValues => ({
  clientPaymentMode: truthyOrUndefined(draft.clientPaymentMode),
  clientPaymentAccount: truthyOrUndefined(draft.clientPaymentAccount),
  clientPaymentMethod: draft.clientPaymentMethod
    ? (isPdvClientRefundMethod(draft.clientPaymentMethod) ? draft.clientPaymentMethod : 'Pix')
    : undefined,
  clientPaymentNotes: truthyOrUndefined(draft.clientPaymentNotes),
  clientPaymentDueDate: truthyOrUndefined(draft.clientPaymentDueDate)
});

/** Valor negociado do rascunho, aceitando "3000.00" e "3000,00"; só vale com o carrinho completo. */
const draftNegotiatedPriceOf = ({ draft, products, cartIds }: RestoreContext): number | undefined => {
  const price = parseDecimalBRL(draft.negotiatedPriceInput);
  const isValid = !!draft.negotiatedPriceInput && Number.isFinite(price) && price > 0;
  return isValid && products.length === cartIds.length ? price : undefined;
};

const restoreCart = (context: RestoreContext) => {
  const { draft, products } = context;
  const firstCondition = products[0]?.condition;
  const negotiatedPrice = draftNegotiatedPriceOf(context);
  const values: DraftRestoreValues = {
    ...(isProductCondition(firstCondition) ? { productConditionFilter: firstCondition } : {}),
    cartItems: products,
    originalSaleId: truthyOrUndefined(draft.originalSaleId),
    originalSaleDate: truthyOrUndefined(draft.originalSaleDate),
    tradeInItems: restoreTradeIns(context),
    ...restoreClientRefund(draft),
    discountConfig: draft.discountConfig || undefined,
    negotiatedPrice
  };
  return { values, draftLoaded: negotiatedPrice !== undefined };
};

const withoutUndefined = (values: DraftRestoreValues): DraftRestoreValues =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as DraftRestoreValues;

/**
 * Decide o que o rascunho repõe na tela. Com aparelhos no rascunho e estoque
 * ainda vazio, espera o estoque carregar.
 */
export const planDraftRestore = (draft: PdvDraft, stock: StockItem[]): DraftRestorePlan => {
  const cartIds = draftCartIdsOf(draft);
  if (cartIds.length > 0 && stock.length === 0) return { status: 'wait' };

  const products = cartIds
    .map((id) => stock.find((item) => item.id === id) || null)
    .filter((item): item is StockItem => !!item);
  const context: RestoreContext = { draft, products, cartIds, warnings: [] };
  const { warnings } = context;
  const header = withoutUndefined({ ...restoreHeader(draft), payments: restorePayments(context) });
  if (cartIds.length === 0) return { status: 'restore', values: header, warnings };

  const cart = restoreCart(context);
  return { status: 'restore', values: { ...header, ...withoutUndefined(cart.values) }, draftLoaded: cart.draftLoaded, warnings };
};
