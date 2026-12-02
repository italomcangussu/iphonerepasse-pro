import { describe, expect, it } from 'vitest';
import { Condition, DeviceType, StockStatus, WarrantyType, type StockItem, type StoreLocation } from '../../types';
import {
  buildStockShareText,
  compareStockItemsForDisplay,
  formatCapacityGb,
  getReservationSummary,
  isReservationExpired,
  listCapacityOptions,
  parseCapacityToGb,
  selectInventoryRows
} from './inventoryViewModel';

const stores: StoreLocation[] = [
  { id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' },
  { id: 'store-2', name: 'Matriz Sobral', city: 'Sobral' }
];

const stockItem = (overrides: Partial<StockItem> = {}): StockItem => ({
  id: overrides.id || 'stock-1',
  type: DeviceType.IPHONE,
  model: overrides.model || 'iPhone 15',
  color: overrides.color || 'Preto',
  hasBox: true,
  capacity: overrides.capacity || '128 GB',
  imei: overrides.imei || '111111111111111',
  condition: overrides.condition || Condition.USED,
  status: overrides.status || StockStatus.AVAILABLE,
  batteryHealth: overrides.batteryHealth,
  storeId: overrides.storeId || 'store-1',
  purchasePrice: overrides.purchasePrice ?? 3000,
  sellPrice: overrides.sellPrice ?? 3900,
  maxDiscount: 0,
  warrantyType: WarrantyType.STORE,
  warrantyEnd: '',
  origin: '',
  notes: '',
  observations: '',
  costs: [],
  photos: [],
  entryDate: overrides.entryDate || '2026-02-01',
  ...overrides
});

describe('inventory view model', () => {
  it('parses capacities and orders by model, capacity, battery and entry date', () => {
    expect(parseCapacityToGb('1 TB')).toBe(1024);
    expect(parseCapacityToGb('512 GB')).toBe(512);
    expect(parseCapacityToGb('')).toBe(0);

    const ordered = [
      stockItem({ id: '128', model: 'iPhone 15', capacity: '128 GB', batteryHealth: 99, entryDate: '2026-02-05' }),
      stockItem({ id: '256-low', model: 'iPhone 15', capacity: '256 GB', batteryHealth: 86, entryDate: '2026-02-06' }),
      stockItem({ id: '256-high', model: 'iPhone 15', capacity: '256 GB', batteryHealth: 93, entryDate: '2026-02-05' }),
      stockItem({ id: '16', model: 'iPhone 16', capacity: '128 GB', condition: Condition.NEW, entryDate: '2026-02-01' })
    ].sort(compareStockItemsForDisplay);

    expect(ordered.map((item) => item.id)).toEqual(['16', '256-high', '256-low', '128']);
  });

  it('filters by status, condition, city store and product search', () => {
    const rows = selectInventoryRows({
      stock: [
        stockItem({ id: 'fortaleza-used', model: 'iPhone 14', storeId: 'store-1', condition: Condition.USED }),
        stockItem({ id: 'fortaleza-new', model: 'iPhone 14', storeId: 'store-1', condition: Condition.NEW }),
        stockItem({ id: 'sobral-used', model: 'iPhone 14 Pro', storeId: 'store-2', condition: Condition.USED }),
        stockItem({ id: 'sold', model: 'iPhone 14', status: StockStatus.SOLD, storeId: 'store-1', condition: Condition.USED })
      ],
      search: '14',
      statuses: [StockStatus.AVAILABLE],
      condition: Condition.USED,
      storeId: 'city:fortaleza',
      stores,
      now: new Date('2026-06-13T12:00:00.000Z')
    });

    expect(rows.map((item) => item.id)).toEqual(['fortaleza-used']);
  });

  it('ignores condition for preparation views and preserves exact generation search ranking', () => {
    const rows = selectInventoryRows({
      stock: [
        stockItem({ id: '13-pro-max', model: 'iPhone 13 Pro Max', status: StockStatus.PREPARATION }),
        stockItem({ id: '13-pro', model: 'iPhone 13 Pro', status: StockStatus.PREPARATION }),
        stockItem({ id: '13', model: 'iPhone 13', status: StockStatus.PREPARATION, condition: Condition.NEW }),
        stockItem({ id: '14-imei', model: 'iPhone 14', status: StockStatus.PREPARATION, imei: '001300000000000' })
      ],
      search: '13',
      statuses: [StockStatus.PREPARATION],
      condition: Condition.USED,
      storeId: 'all',
      stores,
      ignoreCondition: true,
      now: new Date('2026-06-13T12:00:00.000Z')
    });

    expect(rows.map((item) => item.id)).toEqual(['13', '13-pro', '13-pro-max']);
  });

  it('formats share text with sorted groups and card installment values', () => {
    const text = buildStockShareText([
      stockItem({ id: 'used', model: 'iPhone 14', condition: Condition.USED, batteryHealth: 85, sellPrice: 3500 }),
      stockItem({ id: 'new', model: 'iPhone 16', condition: Condition.NEW, batteryHealth: 100, sellPrice: 6700 })
    ], 'whatsapp', { installments: 2, feeRate: 4.09 });

    expect(text).toContain('*📱 LISTA DE ESTOQUE*');
    expect(text).toContain('🆕 *NOVOS*');
    expect(text).toContain('iPhone 16');
    expect(text).toContain('♻️ *SEMINOVOS*');
    expect(text).toContain('iPhone 14');
    expect(text).toContain('2x de');
  });

  it('truncates Instagram share text and keeps reservation dates deterministic', () => {
    const manyItems = Array.from({ length: 80 }, (_, index) => stockItem({
      id: `item-${index}`,
      model: `iPhone ${16 - (index % 4)}`,
      condition: index % 2 === 0 ? Condition.NEW : Condition.USED
    }));
    const instagramText = buildStockShareText(manyItems, 'instagram');
    expect(instagramText.length).toBeLessThanOrEqual(1000);
    expect(instagramText).toContain('...');

    const reserved = stockItem({
      status: StockStatus.RESERVED,
      reservation: {
        id: 'res-1',
        stockItemId: 'stock-1',
        customerName: 'Cliente Reserva',
        customerPhone: '88999990000',
        reservedAt: '2026-06-01T12:00:00.000Z',
        expiresAt: '2026-06-02T00:00:00.000Z',
        depositAmount: null,
        depositPaymentMethod: null,
        notes: null,
        status: 'active',
        releasedAt: null,
        soldAt: null,
        createdAt: '2026-06-01T12:00:00.000Z',
        updatedAt: '2026-06-01T12:00:00.000Z'
      }
    });

    expect(isReservationExpired(reserved, new Date('2026-06-13T12:00:00.000Z'))).toBe(true);
    expect(getReservationSummary(reserved, [])).toContain('Cliente Reserva');

    // A validade é um DIA de calendário: `expiresAt` acima é 02/06 gravado como meia-noite
    // UTC pelo RPC. A reserva tem que valer o dia 02 inteiro e só vencer no dia 03 — antes
    // ela era lida como 01/06 em BRT e morria no próprio dia 02.
    expect(isReservationExpired(reserved, new Date(2026, 5, 2, 12, 0, 0))).toBe(false);
    expect(isReservationExpired(reserved, new Date(2026, 5, 3, 12, 0, 0))).toBe(true);

    const sellers = [
      { id: 'sel-1', name: 'Kauan Lean', email: 'kauan@teste.com', authUserId: 'u-1', storeId: 'st-1', totalSales: 0 }
    ];

    const reservedWithSellerId = stockItem({
      status: StockStatus.RESERVED,
      reservation: {
        ...reserved.reservation!,
        sellerId: 'sel-1'
      }
    });
    expect(getReservationSummary(reservedWithSellerId, sellers)).toBe('Cliente Reserva · 02/06/2026 · Vendedor: Kauan Lean');

    const reservedWithDirectSellerName = stockItem({
      status: StockStatus.RESERVED,
      reservation: {
        ...reserved.reservation!,
        sellerId: null,
        sellerName: 'Edson Gadelha'
      }
    });
    expect(getReservationSummary(reservedWithDirectSellerName, [])).toBe('Cliente Reserva · 02/06/2026 · Vendedor: Edson Gadelha');
  });

  it('lists only real storage capacities, sorted, and keeps the selected one', () => {
    const items = ['1TB', '128 GB', '128GB', '64', '45mm', ''].map((capacity) => stockItem({ capacity }));
    const options = listCapacityOptions(items, 512);

    expect(options).toEqual([64, 128, 512, 1024]);
    expect(options.map(formatCapacityGb)).toEqual(['64 GB', '128 GB', '512 GB', '1 TB']);
  });

  it('filters by storage regardless of how the capacity was typed', () => {
    const rows = selectInventoryRows({
      stock: [
        stockItem({ id: 'spaced', capacity: '256 GB' }),
        stockItem({ id: 'joined', capacity: '256GB' }),
        stockItem({ id: 'other', capacity: '128 GB' })
      ],
      search: '',
      statuses: [StockStatus.AVAILABLE],
      condition: 'all',
      storeId: 'all',
      stores,
      capacityGb: 256,
      now: new Date('2026-06-13T12:00:00.000Z')
    });

    expect(rows.map((item) => item.id).sort()).toEqual(['joined', 'spaced']);
  });
});
