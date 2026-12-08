import type { BusinessProfile, Customer, Sale } from '../../../types';
import { buildCustomerReceiptFields, toReceiptCustomer, type ReceiptField } from '../../../utils/receiptData';
import { buildSaleReceiptTotals, type SaleReceiptTotals } from './receiptTotals';

/** Tudo o que os comprovantes 80mm e A4 da tela de sucesso precisam. */
export type SaleReceiptModel = SaleReceiptTotals & {
  sale: Sale;
  businessProfile?: BusinessProfile | null;
  customer: Customer | null;
  customerName: ReceiptField;
  customerDetails: ReceiptField[];
  sellerName: string;
};

export type SaleReceiptSource = {
  sale: Sale;
  businessProfile?: BusinessProfile | null;
  customer: Customer | null;
  sellerName?: string;
};

export const buildSaleReceiptModel = ({ sale, businessProfile, customer, sellerName }: SaleReceiptSource): SaleReceiptModel => {
  // Mesma lista que o PDF vetorial e a térmica imprimem — o comprovante do
  // WhatsApp sai destes templates, e sair com menos dados seria divergir.
  const [customerName, ...customerDetails] = buildCustomerReceiptFields(toReceiptCustomer(customer));
  return {
    ...buildSaleReceiptTotals(sale),
    sale,
    businessProfile,
    customer,
    customerName,
    customerDetails,
    sellerName: sellerName || 'Não identificado'
  };
};

export const pluralizeTradeIns = (count: number): string => `Troca (${count} aparelho${count !== 1 ? 's' : ''})`;
