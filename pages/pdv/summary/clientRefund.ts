import type { ClientRefundMethod } from '../buildSalePayload';

export const PDV_CLIENT_REFUND_METHODS = ['Pix', 'Dinheiro'] as const;

export type ClientPaymentMode = 'immediate' | 'payable_debt';

export const isPdvClientRefundMethod = (method: unknown): method is ClientRefundMethod => (
  typeof method === 'string' && (PDV_CLIENT_REFUND_METHODS as readonly string[]).includes(method)
);
