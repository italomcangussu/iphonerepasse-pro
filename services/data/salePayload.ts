// Payload das RPCs transacionais de venda (create_sale_full / update_sale_full):
// normaliza itens, pagamentos e trade-ins (com o snapshot do aparelho que o
// banco cria em estoque). Função pura, sem React nem cliente de banco.
import type { Sale } from '../../types';
import { newId } from '../../utils/id';
import { normalizeFinancialAccount } from '../../utils/financialAccounts';
import { toNumber } from './mappers';

export const buildSaleFullPayload = (sale: Sale) => {
  const normalizedTradeInsFromSale = (sale.tradeIns || [])
    .map((tradeIn) => ({
      id: tradeIn.id || newId('sti'),
      stockItemId: tradeIn.stockItemId || null,
      model: tradeIn.model || 'Trade-in',
      capacity: tradeIn.capacity || null,
      color: tradeIn.color || null,
      imei: tradeIn.imei || null,
      condition: tradeIn.condition || null,
      receivedValue: toNumber(tradeIn.receivedValue),
      stockSnapshot: tradeIn.stockSnapshot ? {
        id: tradeIn.stockSnapshot.id,
        type: tradeIn.stockSnapshot.type,
        model: tradeIn.stockSnapshot.model,
        color: tradeIn.stockSnapshot.color,
        hasBox: tradeIn.stockSnapshot.hasBox,
        capacity: tradeIn.stockSnapshot.capacity,
        imei: tradeIn.stockSnapshot.imei,
        condition: tradeIn.stockSnapshot.condition,
        status: tradeIn.stockSnapshot.status,
        simType: tradeIn.stockSnapshot.simType,
        batteryHealth: tradeIn.stockSnapshot.batteryHealth,
        storeId: tradeIn.stockSnapshot.storeId,
        purchasePrice: tradeIn.stockSnapshot.purchasePrice,
        sellPrice: tradeIn.stockSnapshot.sellPrice,
        maxDiscount: tradeIn.stockSnapshot.maxDiscount,
        warrantyType: tradeIn.stockSnapshot.warrantyType,
        warrantyEnd: tradeIn.stockSnapshot.warrantyEnd,
        origin: tradeIn.stockSnapshot.origin,
        notes: tradeIn.stockSnapshot.notes,
        observations: tradeIn.stockSnapshot.observations,
        entryDate: tradeIn.stockSnapshot.entryDate,
        photos: tradeIn.stockSnapshot.photos || []
      } : null
    }))
    .filter((tradeIn) => tradeIn.receivedValue > 0);

  const normalizedTradeIns =
    normalizedTradeInsFromSale.length > 0
      ? normalizedTradeInsFromSale
      : sale.tradeIn
        ? [{
            id: newId('sti'),
            stockItemId: sale.tradeIn.id,
            model: sale.tradeIn.model || 'Trade-in',
            capacity: sale.tradeIn.capacity || null,
            color: sale.tradeIn.color || null,
            imei: sale.tradeIn.imei || null,
            condition: sale.tradeIn.condition || null,
            receivedValue: toNumber(sale.tradeInValue || sale.tradeIn.purchasePrice),
            stockSnapshot: null
          }]
        : [];

  return {
    id: sale.id || newId('sale'),
    customerId: sale.customerId,
    crmLeadId: sale.crmLeadId || null,
    sellerId: sale.sellerId,
    storeId: sale.storeId || sale.items[0]?.storeId || null,
    date: sale.date,
    total: toNumber(sale.total),
    discount: toNumber(sale.discount),
    discountType: sale.discountType || null,
    discountPercent: sale.discountPercent ?? null,
    originalSubtotal: toNumber(
      sale.originalSubtotal,
      sale.items.reduce((acc, item) => acc + toNumber(item.originalSellPrice ?? item.sellPrice), 0)
    ),
    negotiatedSubtotal: toNumber(
      sale.negotiatedSubtotal,
      sale.items.reduce((acc, item) => acc + toNumber(item.sellPrice), 0)
    ),
    commission: toNumber(sale.commission),
    warrantyExpiresAt: sale.warrantyExpiresAt,
    items: sale.items.map((item) => ({
      stockItemId: item.id,
      price: toNumber(item.sellPrice),
      originalPrice: toNumber(item.originalSellPrice ?? item.sellPrice),
      warrantyExpiresAt: item.warrantyExpiresAt || item.warrantyEnd || null
    })),
    paymentMethods: sale.paymentMethods.map((payment) => ({
      type: payment.type,
      amount: toNumber(payment.amount),
      account: payment.account ? normalizeFinancialAccount(payment.account) : null,
      source: payment.source || null,
      reservationId: payment.reservationId || null,
      reservationDepositTransactionId: payment.reservationDepositTransactionId || null,
      installments: payment.installments ?? null,
      cardBrand: payment.cardBrand || null,
      customerAmount: payment.customerAmount ?? null,
      feeRate: payment.feeRate ?? null,
      feeAmount: payment.feeAmount ?? null,
      debtDueDate: payment.debtDueDate || null,
      debtInstallments: payment.debtInstallments ?? null,
      debtNotes: payment.debtNotes || null
    })),
    tradeIns: normalizedTradeIns,
    clientPayment: {
      amount: sale.clientPaymentAmount ?? 0,
      mode: sale.clientPaymentMode ?? null,
      account: sale.clientPaymentAccount ?? null,
      method: sale.clientPaymentMethod ?? null,
      notes: sale.clientPaymentNotes ?? null,
      dueDate: sale.clientPaymentDueDate ?? null
    }
  };
};
