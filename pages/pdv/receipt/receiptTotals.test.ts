import { describe, expect, it } from 'vitest';
import { Condition, DeviceType, StockStatus, WarrantyType, type Sale, type StockItem } from '../../../types';
import { buildSaleReceiptTotals } from './receiptTotals';

const item = (overrides: Partial<StockItem> = {}): StockItem => ({
  id: 'stk-1',
  type: DeviceType.IPHONE,
  model: 'iPhone 14',
  color: 'Preto',
  capacity: '128 GB',
  imei: 'imei-1',
  condition: Condition.USED,
  status: StockStatus.SOLD,
  storeId: 'store-1',
  purchasePrice: 2000,
  sellPrice: 3000,
  maxDiscount: 0,
  warrantyType: WarrantyType.STORE,
  costs: [],
  photos: [],
  entryDate: '2026-02-15',
  ...overrides
});

const sale = (overrides: Partial<Sale> = {}): Sale => ({
  id: 'sale-1',
  customerId: 'cust-1',
  sellerId: 'sel-1',
  items: [item(), item({ id: 'stk-2', sellPrice: 1500.25 })],
  tradeInValue: 0,
  discount: 0,
  total: 4500.25,
  paymentMethods: [],
  date: '2026-03-10T12:00:00.000Z',
  warrantyExpiresAt: null,
  ...overrides
});

describe('buildSaleReceiptTotals', () => {
  it('falls back to the item prices when the sale has no negotiated subtotal', () => {
    const totals = buildSaleReceiptTotals(sale());
    expect(totals.negotiatedSubtotal).toBe(4500.25);
    expect(totals.tradeIns).toEqual([]);
    expect(totals.tradeInSubtotal).toBe(0);
    expect(totals.discountAmount).toBe(0);
    expect(totals.discountPercent).toBeNull();
  });

  it('sums the trade-ins received value and the card fees', () => {
    const totals = buildSaleReceiptTotals(sale({
      negotiatedSubtotal: 5000,
      discount: 100.005,
      discountPercent: 2,
      tradeIns: [
        { id: 'ti-1', stockItemId: 'sti-1', model: 'iPhone 11', receivedValue: 800 },
        { id: 'ti-2', stockItemId: 'sti-2', model: 'iPhone XR', receivedValue: 450.5 }
      ],
      tradeInValue: 1250.5,
      paymentMethods: [
        { type: 'Cartão', amount: 1000, customerAmount: 1050.25, feeAmount: 50.25 },
        { type: 'Cartão Débito', amount: 500, customerAmount: 509.53, feeAmount: 9.53 },
        { type: 'Pix', amount: 300 }
      ]
    }));
    expect(totals.negotiatedSubtotal).toBe(5000);
    expect(totals.discountAmount).toBe(100.01);
    expect(totals.discountPercent).toBe(2);
    expect(totals.tradeIns.map((tradeIn) => tradeIn.model)).toEqual(['iPhone 11', 'iPhone XR']);
    expect(totals.tradeInSubtotal).toBe(1250.5);
    expect(totals.cardFeeTotal).toBe(59.78);
    expect(totals.paidByCustomerTotal).toBeCloseTo(1859.78, 2);
  });

  it('turns the legacy single trade-in into one receipt row', () => {
    const totals = buildSaleReceiptTotals(sale({
      tradeIn: item({ id: 'legacy', model: 'iPhone 15 Pro', capacity: '', color: '', imei: '' }),
      tradeInValue: 1600
    }));
    expect(totals.tradeIns).toEqual([{
      id: 'legacy-sale-1',
      stockItemId: 'legacy',
      model: 'iPhone 15 Pro',
      capacity: undefined,
      color: undefined,
      imei: undefined,
      condition: Condition.USED,
      receivedValue: 1600
    }]);
    expect(totals.tradeInSubtotal).toBe(1600);
  });

  it('counts the net amount when a payment has customerAmount 0', () => {
    const totals = buildSaleReceiptTotals(sale({
      paymentMethods: [{ type: 'Cartão', amount: 200, customerAmount: 0 }]
    }));
    expect(totals.paidByCustomerTotal).toBe(200);
  });
});
