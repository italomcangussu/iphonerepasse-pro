// Mapeadores puros de estoque, reserva e venda (linha do banco ↔ tipos do app).
import type {
  PaymentMethod,
  Sale,
  SaleTradeInItem,
  Seller,
  StockItem,
  StockReservation,
  StockReservationInput
} from '../../types';
import {
  assertValidDepositParts,
  mapDepositPartsFromDb,
  mapTradeInFromDb,
  normalizeTradeIn,
  resolveInputDepositParts,
  sumDepositParts
} from '../../lib/reservationDeposits';
import { normalizeFinancialAccount } from '../../utils/financialAccounts';
import { toNumber, toOptionalNumber } from './mappers';

export const mapStockReservation = (reservation: any): StockReservation => ({
  id: reservation.id,
  stockItemId: reservation.stock_item_id,
  customerName: reservation.customer_name,
  customerPhone: reservation.customer_phone,
  reservedAt: reservation.reserved_at,
  expiresAt: reservation.expires_at || null,
  depositAmount: reservation.deposit_amount === null || reservation.deposit_amount === undefined ? null : toNumber(reservation.deposit_amount),
  depositPaymentMethod: reservation.deposit_payment_method || null,
  depositParts: mapDepositPartsFromDb(reservation),
  tradeIn: mapTradeInFromDb(reservation.trade_in),
  depositTransactionId: reservation.deposit_transaction_id || null,
  depositRefundTransactionId: reservation.deposit_refund_transaction_id || null,
  depositRefundedAt: reservation.deposit_refunded_at || null,
  depositRetainedAt: reservation.deposit_retained_at || null,
  soldSaleId: reservation.sold_sale_id || null,
  notes: reservation.notes || null,
  sellerId: reservation.seller_id || null,
  sellerName: reservation.seller_name || null,
  createdBy: reservation.created_by || null,
  status: reservation.status,
  releasedAt: reservation.released_at || null,
  soldAt: reservation.sold_at || null,
  createdAt: reservation.created_at,
  updatedAt: reservation.updated_at
});

export const normalizeReservationInput = (
  input: StockReservationInput,
  context: { profileSellerId?: string | null; sellers: Seller[] }
) => {
  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  if (!customerName) throw new Error('Informe o cliente da reserva.');
  if (!customerPhone) throw new Error('Informe o telefone da reserva.');

  const depositParts = resolveInputDepositParts(input);
  assertValidDepositParts(depositParts);
  const depositAmount = depositParts.length > 0 ? sumDepositParts(depositParts) : null;
  const depositPaymentMethod = depositParts[0]?.method || null;
  const tradeIn = normalizeTradeIn(input.tradeIn);

  const sellerId = input.sellerId?.trim() || context.profileSellerId || null;
  const sellerName = input.sellerName?.trim() || (sellerId ? context.sellers.find(s => s.id === sellerId)?.name : null) || null;

  return {
    customerName,
    customerPhone,
    expiresAt: input.expiresAt || null,
    depositAmount,
    depositPaymentMethod,
    depositParts,
    tradeIn,
    notes: input.notes?.trim() || null,
    sellerId,
    sellerName,
  };
};

export const mapReservationToDbPayload = (input: ReturnType<typeof normalizeReservationInput>) => ({
  customer_name: input.customerName,
  customer_phone: input.customerPhone,
  expires_at: input.expiresAt,
  deposit_amount: input.depositAmount,
  deposit_payment_method: input.depositPaymentMethod,
  trade_in: input.tradeIn,
  notes: input.notes,
  seller_id: input.sellerId,
  seller_name: input.sellerName
});

export const mapStockItem = (i: any, reservation?: StockReservation | null): StockItem => {
  const observations = i.observations ?? i.notes ?? '';
  const simType =
    i.sim_type === 'Physical' || i.sim_type === 'Virtual' || i.sim_type === 'Both' || i.sim_type === 'None'
      ? i.sim_type
      : undefined;
  return {
    id: i.id,
    type: i.type,
    model: i.model,
    color: i.color,
    hasBox: i.has_box ?? false,
    capacity: i.capacity,
    ram: i.ram ?? undefined,
    imei: i.imei,
    condition: i.condition,
    status: i.status,
    simType,
    batteryHealth: toOptionalNumber(i.battery_health),
    storeId: i.store_id,
    purchasePrice: toNumber(i.purchase_price),
    sellPrice: toNumber(i.sell_price),
    maxDiscount: toNumber(i.max_discount),
    warrantyType: i.warranty_type,
    warrantyEnd: i.warranty_end,
    warrantyExpiresAt: i.warranty_expires_at || i.warranty_end || null,
    origin: i.origin,
    notes: i.notes ?? observations,
    observations,
    entryDate: i.entry_date,
    photos: i.photos || [],
    videos: i.videos || [],
    costs: i.costs?.map((c: any) => ({ id: c.id, description: c.description, amount: toNumber(c.amount), date: c.date })) || [],
    reservation: reservation || null
  };
};

// `stock` resolve itens de venda e trade-in legados que vieram sem o aparelho aninhado.
export const mapSale = (s: any, stock: StockItem[]): Sale => {
  const items: StockItem[] = (s.sale_items || [])
    .map((si: any) => {
      const mappedStockItem = si?.stock_item
        ? mapStockItem(si.stock_item)
        : stock.find((stockItem) => stockItem.id === si?.stock_item_id) || null;

      if (!mappedStockItem) return null;

      const saleItemPrice = toOptionalNumber(si?.price);
      const originalSaleItemPrice = toOptionalNumber(si?.original_price);

      return {
        ...mappedStockItem,
        sellPrice: saleItemPrice ?? mappedStockItem.sellPrice,
        originalSellPrice: originalSaleItemPrice ?? mappedStockItem.sellPrice
      };
    })
    .filter((item: StockItem | null): item is StockItem => item !== null);

  const paymentMethods: PaymentMethod[] = (s.payment_methods || []).map((pm: any) => ({
    type: pm.type as PaymentMethod['type'],
    amount: toNumber(pm.amount),
    account: pm.account ? normalizeFinancialAccount(pm.account) : undefined,
    source: pm.source || undefined,
    reservationId: pm.reservation_id || undefined,
    reservationDepositTransactionId: pm.reservation_deposit_transaction_id || undefined,
    installments: toOptionalNumber(pm.installments),
    cardBrand: pm.card_brand || undefined,
    customerAmount: toOptionalNumber(pm.customer_amount),
    feeRate: toOptionalNumber(pm.fee_rate),
    feeAmount: toOptionalNumber(pm.fee_amount),
    debtDueDate: pm.debt_due_date || undefined,
    debtInstallments: toOptionalNumber(pm.debt_installments),
    debtNotes: pm.debt_notes || undefined
  }));

  const tradeIns: SaleTradeInItem[] = (s.sale_trade_in_items || []).map((tradeIn: any) => ({
    id: tradeIn.id,
    saleId: tradeIn.sale_id || s.id,
    stockItemId: tradeIn.stock_item_id || undefined,
    model: tradeIn.model || 'Trade-in',
    capacity: tradeIn.capacity || undefined,
    color: tradeIn.color || undefined,
    imei: tradeIn.imei || undefined,
    condition: tradeIn.condition || undefined,
    receivedValue: toNumber(tradeIn.received_value)
  }));

  const tradeInValue =
    tradeIns.length > 0
      ? tradeIns.reduce((acc, tradeIn) => acc + toNumber(tradeIn.receivedValue), 0)
      : toNumber(s.trade_in_value);

  const legacyTradeIn = s.trade_in_id
    ? stock.find((stockItem) => stockItem.id === s.trade_in_id)
    : undefined;

  const fallbackNegotiatedSubtotal = items.reduce((acc, item) => acc + toNumber(item.sellPrice), 0);
  const fallbackOriginalSubtotal = items.reduce(
    (acc, item) => acc + toNumber(item.originalSellPrice ?? item.sellPrice),
    0
  );

  return {
    id: s.id,
    saleNumber: toOptionalNumber(s.sale_number) ?? undefined,
    customerId: s.customer_id,
    crmLeadId: s.crm_lead_id || null,
    sellerId: s.seller_id,
    items,
    tradeIn: legacyTradeIn,
    tradeIns,
    tradeInValue,
    discount: toNumber(s.discount),
    discountType: s.discount_type || null,
    discountPercent: toOptionalNumber(s.discount_percent) ?? null,
    originalSubtotal: toNumber(s.original_subtotal, fallbackOriginalSubtotal),
    negotiatedSubtotal: toNumber(s.negotiated_subtotal, fallbackNegotiatedSubtotal),
    commission: toOptionalNumber(s.commission) ?? undefined,
    total: toNumber(s.total),
    paymentMethods,
    date: s.date,
    warrantyExpiresAt: s.warranty_expires_at || null,
    storeId: s.store_id || undefined,
    notes: s.notes || undefined,
    clientPaymentAmount: toOptionalNumber(s.client_payment_amount) ?? null,
    clientPaymentMode: (s.client_payment_mode as 'immediate' | 'payable_debt' | null) ?? null,
    clientPaymentAccount: s.client_payment_account || null,
    clientPaymentMethod: s.client_payment_method || null,
    clientPaymentNotes: s.client_payment_notes || null,
    clientPaymentDueDate: s.client_payment_due_date || null,
    observations: s.observations || undefined
  };
};
