import type { Sale, SaleTradeInItem } from '../../../types';
import { roundCurrency } from '../../../utils/pdvPricing';
import {
  getNegotiatedSubtotal,
  getSaleCardFeeTotal,
  getSaleTradeIns,
  getSaleTradeInSubtotal
} from '../../../utils/receiptData';

export type SaleReceiptTotals = {
  tradeIns: SaleTradeInItem[];
  tradeInSubtotal: number;
  negotiatedSubtotal: number;
  discountAmount: number;
  discountPercent: number | null;
  cardFeeTotal: number;
  /** Soma do que o cliente pagou nas formas de pagamento (sem a troca). */
  paidByCustomerTotal: number;
};

/** Totais que os comprovantes 80mm e A4 da tela de sucesso do PDV mostram. */
export const buildSaleReceiptTotals = (sale: Sale): SaleReceiptTotals => ({
  tradeIns: getSaleTradeIns(sale),
  tradeInSubtotal: getSaleTradeInSubtotal(sale),
  negotiatedSubtotal: getNegotiatedSubtotal(sale),
  discountAmount: roundCurrency(sale.discount || 0),
  discountPercent: sale.discountPercent ?? null,
  cardFeeTotal: getSaleCardFeeTotal(sale),
  // `||` de propósito: pagamento com customerAmount 0 conta o líquido, como sempre contou.
  paidByCustomerTotal: sale.paymentMethods.reduce(
    (acc, payment) => acc + (payment.customerAmount || payment.amount),
    0
  )
});
