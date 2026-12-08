import { describe, expect, it } from 'vitest';
import {
  mapPayableDebt,
  mapProfile,
  mapReservationMessageSettings,
  mapTransaction,
  mergeSaleLinkedRows,
  toNumber,
  toOptionalNumber
} from './mappers';
import { mapSale, mapStockItem, normalizeReservationInput } from './stockMappers';
import { DEFAULT_RESERVATION_MESSAGE_TEMPLATE } from '../../lib/reservationMessage';
import type { StockItem } from '../../types';

describe('numeric coercion', () => {
  it('toNumber falls back on non-finite values', () => {
    expect(toNumber('12.5')).toBe(12.5);
    expect(toNumber('abc')).toBe(0);
    expect(toNumber(undefined, 7)).toBe(7);
    expect(toNumber(null)).toBe(0);
  });

  it('toOptionalNumber keeps empty values undefined', () => {
    expect(toOptionalNumber('')).toBeUndefined();
    expect(toOptionalNumber(null)).toBeUndefined();
    expect(toOptionalNumber('x')).toBeUndefined();
    expect(toOptionalNumber('0')).toBe(0);
  });
});

describe('mergeSaleLinkedRows', () => {
  it('replaces the rows of the sale and keeps unrelated ones after the incoming rows', () => {
    const current = [
      { id: 'a', saleId: 's1' },
      { id: 'b', saleId: 's2' },
      { id: 'c', saleId: null }
    ];
    const merged = mergeSaleLinkedRows(current, 's1', [{ id: 'd', saleId: 's1' }, { id: 'c', saleId: 's1' }]);
    expect(merged.map((row) => row.id)).toEqual(['d', 'c', 'b']);
  });
});

describe('settings and finance mappers', () => {
  it('falls back to the default reservation template when the row is blank', () => {
    expect(mapReservationMessageSettings(null)).toEqual({ template: DEFAULT_RESERVATION_MESSAGE_TEMPLATE, sendByDefault: true });
    expect(mapReservationMessageSettings({ template: '  ', send_by_default: false })).toEqual({
      template: DEFAULT_RESERVATION_MESSAGE_TEMPLATE,
      sendByDefault: false
    });
  });

  it('maps the business profile with the AI settings store', () => {
    const profile = mapProfile({ name: 'Loja', logo_url: 'l', primary_color: '#000' }, { store_id: 'store-1' });
    expect(profile).toMatchObject({ storeId: 'store-1', name: 'Loja', logoUrl: 'l', primaryColor: '#000' });
    expect(profile.businessHours).toBeDefined();
  });

  it('maps a transaction defaulting createdAt to the date and links to null', () => {
    expect(mapTransaction({ id: 't', type: 'IN', category: 'Venda', amount: '10', date: 'd', account: 'Cofre' })).toMatchObject({
      amount: 10,
      createdAt: 'd',
      description: '',
      saleId: null,
      payableDebtId: null,
      payeeSellerId: null
    });
  });

  it('maps a payable debt with defaults', () => {
    expect(mapPayableDebt({ id: 'p', creditor_id: 'c', status: 'Aberta', due_date: '2026-01-01' })).toMatchObject({
      creditorName: '',
      originalAmount: 0,
      firstDueDate: '2026-01-01',
      installmentsTotal: undefined,
      source: 'manual',
      saleId: null
    });
  });
});

const stockRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'stk-1',
  type: 'iPhone',
  model: 'iPhone 14',
  color: 'Azul',
  capacity: '128 GB',
  imei: '1',
  condition: 'Seminovo',
  status: 'Disponível',
  store_id: 'store-1',
  purchase_price: '2000',
  sell_price: '3000',
  max_discount: null,
  entry_date: '2026-01-01',
  ...overrides
});

describe('mapStockItem', () => {
  it('normalizes sim type, observations and costs', () => {
    const item = mapStockItem(stockRow({ sim_type: 'eSIM', notes: 'nota', costs: [{ id: 'c', description: 'd', amount: '5', date: 'x' }] }));
    expect(item).toMatchObject({
      simType: undefined,
      observations: 'nota',
      notes: 'nota',
      purchasePrice: 2000,
      maxDiscount: 0,
      hasBox: false,
      photos: [],
      videos: [],
      reservation: null,
      warrantyExpiresAt: null
    });
    expect(item.costs).toEqual([{ id: 'c', description: 'd', amount: 5, date: 'x' }]);
    expect(mapStockItem(stockRow({ sim_type: 'Both', observations: 'obs' })).observations).toBe('obs');
  });
});

describe('mapSale', () => {
  const stock = [mapStockItem(stockRow()), mapStockItem(stockRow({ id: 'trade-1', model: 'iPhone 11' }))] as StockItem[];

  it('resolves sale items from the loaded stock and computes subtotal fallbacks', () => {
    const sale = mapSale(
      {
        id: 'sale-1',
        sale_items: [{ stock_item_id: 'stk-1', price: '2800' }, { stock_item_id: 'missing' }],
        payment_methods: [{ type: 'Pix', amount: '2800', account: 'Cofre', installments: '' }],
        trade_in_id: 'trade-1',
        trade_in_value: '500',
        total: '2300'
      },
      stock
    );
    expect(sale.items).toHaveLength(1);
    expect(sale.items[0]).toMatchObject({ id: 'stk-1', sellPrice: 2800, originalSellPrice: 3000 });
    expect(sale.negotiatedSubtotal).toBe(2800);
    expect(sale.originalSubtotal).toBe(3000);
    expect(sale.tradeIn?.id).toBe('trade-1');
    expect(sale.tradeInValue).toBe(500);
    expect(sale.paymentMethods[0]).toMatchObject({ type: 'Pix', amount: 2800, installments: undefined });
  });

  it('sums trade-in rows instead of the legacy trade_in_value', () => {
    const sale = mapSale(
      {
        id: 'sale-2',
        sale_items: [{ stock_item: stockRow({ id: 'nested' }), original_price: '3100' }],
        sale_trade_in_items: [{ id: 't1', received_value: '300' }, { id: 't2', sale_id: 'x', model: 'iPhone X', received_value: 200 }],
        trade_in_value: 999
      },
      []
    );
    expect(sale.items[0]).toMatchObject({ id: 'nested', sellPrice: 3000, originalSellPrice: 3100 });
    expect(sale.tradeInValue).toBe(500);
    expect(sale.tradeIns.map((tradeIn) => [tradeIn.saleId, tradeIn.model])).toEqual([['sale-2', 'Trade-in'], ['x', 'iPhone X']]);
  });
});

describe('normalizeReservationInput', () => {
  const sellers = [{ id: 'sel-1', name: 'Ana', email: '', authUserId: '', storeId: '', totalSales: 0 }];

  it('requires customer name and phone', () => {
    expect(() => normalizeReservationInput({ customerName: ' ', customerPhone: '1' }, { sellers })).toThrow('Informe o cliente da reserva.');
    expect(() => normalizeReservationInput({ customerName: 'a', customerPhone: ' ' }, { sellers })).toThrow('Informe o telefone da reserva.');
  });

  it('falls back to the profile seller and resolves its name', () => {
    const normalized = normalizeReservationInput(
      { customerName: ' João ', customerPhone: ' 85 ', notes: '  ' },
      { profileSellerId: 'sel-1', sellers }
    );
    expect(normalized).toMatchObject({
      customerName: 'João',
      customerPhone: '85',
      expiresAt: null,
      depositAmount: null,
      depositPaymentMethod: null,
      notes: null,
      sellerId: 'sel-1',
      sellerName: 'Ana'
    });
  });
});
