// Testes de caracterização das ações de domínio do DataProvider (configurações,
// simulador, cadastros, peças/custos, credores/dívidas a pagar e categorias).
// Fixam o que cada ação grava no Supabase e como o estado exposto por useData()
// muda — a rede que permite fatiar o dataContext em módulos sem regressão.
import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DataProvider, useData } from './dataContext';
import type { DataContextType } from './data/dataContextTypes';
import { DeviceType } from '../types';

type Row = Record<string, unknown>;
type Write = { table: string; op: 'insert' | 'upsert' | 'update' | 'delete'; payload?: unknown; filters: Row };

const { fake, useAuthMock, trackUxEventMock } = vi.hoisted(() => {
  const state = {
    rows: {} as Record<string, Record<string, unknown>[]>,
    writes: [] as Array<{ table: string; op: 'insert' | 'upsert' | 'update' | 'delete'; payload?: unknown; filters: Record<string, unknown> }>,
    rpcCalls: [] as Array<{ fn: string; args: unknown }>,
    rpcResults: {} as Record<string, { data: unknown; error: unknown }>,
    failures: {} as Record<string, { message: string }>,
    throwingTables: new Set<string>(),
    failOnce: {} as Record<string, { message: string }>,
    reads: [] as Array<{ table: string; filters: Record<string, unknown> }>
  };

  const createBuilder = (table: string) => {
    const filters: Record<string, unknown> = {};
    let op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
    let payload: unknown;
    let mode: 'list' | 'single' | 'maybeSingle' = 'list';

    const resolve = () => {
      const key = `${table}:${op}`;
      const failure = state.failures[key] ?? state.failOnce[key];
      delete state.failOnce[key];
      if (op !== 'select') {
        state.writes.push({ table, op, payload, filters: { ...filters } });
      } else {
        state.reads.push({ table, filters: { ...filters } });
      }
      if (failure) return { data: null, error: failure };

      const tableRows = state.rows[table] || [];
      const matches = tableRows.filter((row) => Object.entries(filters).every(([key, value]) => row[key] === value));
      let data: unknown;
      if (op === 'insert' || op === 'upsert') {
        const written = Array.isArray(payload) ? payload : [payload];
        data = mode === 'list' ? written : written[0];
      } else if (op === 'update') {
        const merged = matches.map((row) => ({ ...row, ...(payload as Record<string, unknown>) }));
        data = mode === 'list' ? merged : merged[0] ?? null;
      } else if (op === 'delete') {
        data = null;
      } else {
        data = mode === 'list' ? matches : matches[0] ?? null;
      }
      return { data, error: null };
    };

    const builder: Record<string, unknown> = {};
    const chain = (fn?: () => void) => (..._args: unknown[]) => {
      fn?.();
      return builder;
    };
    Object.assign(builder, {
      select: chain(),
      order: chain(),
      range: chain(),
      limit: chain(),
      in: chain(),
      or: chain(),
      contains: chain(),
      eq: (column: string, value: unknown) => {
        filters[column] = value;
        return builder;
      },
      insert: (value: unknown) => {
        op = 'insert';
        payload = value;
        return builder;
      },
      upsert: (value: unknown) => {
        op = 'upsert';
        payload = value;
        return builder;
      },
      update: (value: unknown) => {
        op = 'update';
        payload = value;
        return builder;
      },
      delete: () => {
        op = 'delete';
        return builder;
      },
      single: () => {
        mode = 'single';
        return Promise.resolve(resolve());
      },
      maybeSingle: () => {
        mode = 'maybeSingle';
        return Promise.resolve(resolve());
      },
      then: (onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
        Promise.resolve(resolve()).then(onFulfilled, onRejected)
    });
    return builder;
  };

  const channel = {
    on: () => channel,
    subscribe: () => channel
  };

  return {
    fake: {
      state,
      client: {
        from: (table: string) => {
          if (state.throwingTables.has(table)) throw new TypeError(`Failed to fetch ${table}`);
          return createBuilder(table);
        },
        rpc: (fn: string, args: unknown) => {
          state.rpcCalls.push({ fn, args });
          return Promise.resolve(state.rpcResults[fn] ?? { data: null, error: null });
        },
        functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
        channel: () => channel,
        removeChannel: () => Promise.resolve()
      }
    },
    useAuthMock: vi.fn(),
    trackUxEventMock: vi.fn()
  };
});

vi.mock('./supabase', () => ({ supabase: fake.client }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => useAuthMock() }));
vi.mock('./telemetry', () => ({ trackUxEvent: (event: unknown) => trackUxEventMock(event) }));
vi.mock('../utils/id', () => ({ newId: (prefix: string) => `${prefix}-new` }));

const state = fake.state;

const seedRows = (): Record<string, Row[]> => ({
  business_profile: [],
  card_fee_settings: [],
  reservation_message_settings: [],
  crm_ai_entry_settings: [],
  simulator_trade_in_values: [
    { id: 'stv-1', model: 'iPhone 13', capacity: '128 GB', base_value: '1800', is_active: true, created_at: 'c', updated_at: 'u' }
  ],
  simulator_trade_in_adjustments: [
    { id: 'sta-1', label: 'Tela trincada', model: null, capacity: null, amount_delta: '-300', is_active: true, created_at: 'c', updated_at: 'u' }
  ],
  stores: [{ id: 'store-1', name: 'Loja Centro', city: 'Fortaleza' }],
  customers: [],
  sellers: [{ id: 'sel-1', name: 'Ana', email: null, auth_user_id: null, store_id: 'store-1', total_sales: 2 }],
  stock_items: [
    {
      id: 'stk-1', type: 'iPhone', model: 'iPhone 14', color: 'Azul', capacity: '128 GB', imei: '111', condition: 'Seminovo',
      status: 'Disponível', store_id: 'store-1', purchase_price: 2000, sell_price: 3000, max_discount: 0,
      entry_date: '2026-01-01', photos: [], costs: []
    }
  ],
  stock_reservations: [],
  device_catalog: [{ id: 'dev-1', type: 'iPhone', model: 'iPhone 14', color: 'Azul' }],
  debts: [],
  debt_payments: [],
  parts_inventory: [
    { id: 'part-b', name: 'BATERIA', quantity: 5, unit_cost: 80, created_at: 'c', updated_at: 'u' },
    { id: 'part-t', name: 'TELA', quantity: 2, unit_cost: 300, created_at: 'c', updated_at: 'u' }
  ],
  transactions: [
    { id: 'trx-entry', type: 'IN', category: 'Empréstimo', amount: 500, date: '2026-01-02', description: 'Entrada', account: 'Cofre', payable_debt_id: 'pdbt-open' },
    { id: 'trx-pay', type: 'OUT', category: 'Fornecedor', amount: 100, date: '2026-01-03', description: 'Pagamento', account: 'Cofre', payable_debt_payment_id: 'pdpm-1' }
  ],
  cost_history: [
    { id: 'costh-1', model: 'iPhone 14', description: 'Película', amount: 20, count: 3, last_used: 'x' }
  ],
  finance_categories: [{ id: 'fcat-1', name: 'Aluguel', type: 'OUT', is_default: false, created_at: 'c' }],
  creditors: [
    { id: 'cred-1', name: 'Banco', document: '123', document_type: 'CNPJ', phone: '859', email: null, notes: null, created_at: 'c', updated_at: 'u' },
    { id: 'cred-2', name: 'Agiota', document: null, document_type: null, phone: null, email: null, notes: null, created_at: 'c', updated_at: 'u' }
  ],
  payable_debts: [
    {
      id: 'pdbt-open', creditor_id: 'cred-1', creditor_name: 'Banco', original_amount: 500, remaining_amount: 400,
      status: 'Parcial', due_date: null, first_due_date: null, installments_total: 2, notes: null, source: 'manual',
      sale_id: null, created_at: 'c', updated_at: 'u'
    },
    {
      id: 'pdbt-fresh', creditor_id: 'cred-2', creditor_name: 'Agiota', original_amount: 200, remaining_amount: 200,
      status: 'Aberta', due_date: null, first_due_date: null, installments_total: null, notes: null, source: 'manual',
      sale_id: null, created_at: 'c', updated_at: 'u'
    }
  ],
  payable_debt_payments: [
    { id: 'pdpm-1', payable_debt_id: 'pdbt-open', amount: 100, payment_method: 'Pix', account: 'Cofre', paid_at: '2026-01-03T10:00:00.000Z', notes: null, created_at: 'c' },
    { id: 'pdpm-0', payable_debt_id: 'pdbt-open', amount: 0, payment_method: 'Pix', account: 'Cofre', paid_at: '2026-01-01T10:00:00.000Z', notes: null, created_at: 'c' }
  ]
});

const latest: { current: DataContextType | null } = { current: null };

function Probe() {
  latest.current = useData();
  return null;
}

const data = (): DataContextType => {
  if (!latest.current) throw new Error('DataProvider not rendered');
  return latest.current;
};

const writesTo = (table: string): Write[] => state.writes.filter((write) => write.table === table);
const eventNames = () => trackUxEventMock.mock.calls.map(([event]) => (event as { name: string }).name);

const renderLoaded = async ({ finance = false } = {}) => {
  render(<DataProvider><Probe /></DataProvider>);
  await waitFor(() => expect(data().loading).toBe(false));
  if (finance) {
    await act(async () => {
      await data().ensureFinanceLoaded();
    });
    await waitFor(() => expect(data().creditors.length).toBeGreaterThan(0));
  }
  state.writes.length = 0;
  state.reads.length = 0;
  trackUxEventMock.mockClear();
};

const run = async <T,>(action: () => Promise<T>): Promise<T> => {
  let result: T | undefined;
  await act(async () => {
    result = await action();
  });
  return result as T;
};

beforeEach(() => {
  state.rows = seedRows();
  state.writes.length = 0;
  state.reads.length = 0;
  state.rpcCalls.length = 0;
  state.rpcResults = {};
  state.failures = {};
  state.throwingTables.clear();
  state.failOnce = {};
  latest.current = null;
  trackUxEventMock.mockClear();
  useAuthMock.mockReturnValue({ isAuthenticated: true, isLoading: false, role: 'admin', profile: { sellerId: 'sel-1' } });
});

describe('DataProvider settings actions (characterization)', () => {
  it('upserts normalized card fee settings and exposes them', async () => {
    await renderLoaded();
    await run(() => data().updateCardFeeSettings({ visaMasterRates: [1, 2], otherRates: [3], debitRate: 1.5 } as never));

    expect(writesTo('card_fee_settings')).toHaveLength(1);
    const payload = writesTo('card_fee_settings')[0].payload as Row;
    expect(payload.id).toBe('default');
    expect(payload.debit_rate).toBe(data().cardFeeSettings.debitRate);
    expect(payload.visa_master_rates).toEqual(data().cardFeeSettings.visaMasterRates);
  });

  it('rejects a card fee upsert error without changing state', async () => {
    await renderLoaded();
    const before = data().cardFeeSettings;
    state.failures['card_fee_settings:upsert'] = { message: 'boom' };
    await expect(run(() => data().updateCardFeeSettings({ visaMasterRates: [], otherRates: [], debitRate: 9 } as never)))
      .rejects.toEqual({ message: 'boom' });
    expect(data().cardFeeSettings).toBe(before);
  });

  it('trims the reservation message template and maps the saved row', async () => {
    await renderLoaded();
    await run(() => data().updateReservationMessageSettings({ template: '  Olá {cliente}  ', sendByDefault: false }));

    expect(writesTo('reservation_message_settings')[0].payload).toEqual({ id: 'default', template: 'Olá {cliente}', send_by_default: false });
    expect(data().reservationMessageSettings).toEqual({ template: 'Olá {cliente}', sendByDefault: false });
  });

  it('refuses an empty reservation message template without writing', async () => {
    await renderLoaded();
    await expect(run(() => data().updateReservationMessageSettings({ template: '   ', sendByDefault: true })))
      .rejects.toThrow('Informe o texto da mensagem automática da reserva.');
    expect(writesTo('reservation_message_settings')).toHaveLength(0);
  });

  it('updates the business profile, falling back to the first store for business hours', async () => {
    await renderLoaded();
    await run(() => data().updateBusinessProfile({
      name: 'Loja', cnpj: '1', phone: '2', email: 'e', address: 'a', instagram: 'i', logoUrl: 'l', primaryColor: '#fff',
      businessHours: undefined as never, specialBusinessHours: undefined as never
    }));

    expect(writesTo('business_profile')[0].payload).toEqual({
      id: '1', name: 'Loja', cnpj: '1', phone: '2', email: 'e', address: 'a', instagram: 'i', logo_url: 'l', primary_color: '#fff'
    });
    expect((writesTo('crm_ai_entry_settings')[0].payload as Row).store_id).toBe('store-1');
    expect(data().businessProfile.storeId).toBe('store-1');
    expect(data().businessProfile.name).toBe('Loja');
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('skips the business hours write when no store id can be resolved', async () => {
    state.rows.stores = [];
    await renderLoaded();
    await run(() => data().updateBusinessProfile({ name: 'Loja', cnpj: '', phone: '', email: '', address: '', instagram: '' } as never));

    expect(state.rpcCalls.map((call) => call.fn)).toEqual(['resolve_crm_default_store_id']);
    expect(writesTo('crm_ai_entry_settings')).toHaveLength(0);
    expect(data().businessProfile.storeId).toBe('');
  });
});

describe('DataProvider simulator trade-in actions (characterization)', () => {
  it('loads and maps simulator values and adjustments', async () => {
    await renderLoaded();
    expect(data().simulatorTradeInValues).toEqual([
      { id: 'stv-1', model: 'iPhone 13', capacity: '128 GB', baseValue: 1800, isActive: true, createdAt: 'c', updatedAt: 'u' }
    ]);
    expect(data().simulatorTradeInAdjustments[0]).toMatchObject({ id: 'sta-1', amountDelta: -300, model: null });
  });

  it('upserts a new value (appending) and an existing value (replacing)', async () => {
    await renderLoaded();
    await run(() => data().upsertSimulatorTradeInValue({ model: 'iPhone 15', capacity: '256 GB', baseValue: 3000 }));
    expect(writesTo('simulator_trade_in_values')[0].payload).toEqual({ model: 'iPhone 15', capacity: '256 GB', base_value: 3000, is_active: true });
    expect(data().simulatorTradeInValues.map((item) => item.model)).toEqual(['iPhone 13', 'iPhone 15']);

    await run(() => data().upsertSimulatorTradeInValue({ id: 'stv-1', model: 'iPhone 13', capacity: '128 GB', baseValue: 1700, isActive: false }));
    expect(data().simulatorTradeInValues[0]).toMatchObject({ id: 'stv-1', baseValue: 1700, isActive: false });
  });

  it('patches only provided fields of a value and removes it', async () => {
    await renderLoaded();
    await run(() => data().updateSimulatorTradeInValue('stv-1', { baseValue: 1500 }));
    expect(writesTo('simulator_trade_in_values')[0]).toMatchObject({ op: 'update', payload: { base_value: 1500 }, filters: { id: 'stv-1' } });
    expect(data().simulatorTradeInValues[0].baseValue).toBe(1500);

    await run(() => data().removeSimulatorTradeInValue('stv-1'));
    expect(writesTo('simulator_trade_in_values')[1]).toMatchObject({ op: 'delete', filters: { id: 'stv-1' } });
    expect(data().simulatorTradeInValues).toEqual([]);
  });

  it('upserts, patches and removes adjustments, nulling empty model/capacity', async () => {
    await renderLoaded();
    await run(() => data().upsertSimulatorTradeInAdjustment({ label: 'Sem caixa', amountDelta: -50, model: '', capacity: '' }));
    expect(writesTo('simulator_trade_in_adjustments')[0].payload).toEqual({
      label: 'Sem caixa', model: null, capacity: null, amount_delta: -50, is_active: true
    });
    expect(data().simulatorTradeInAdjustments).toHaveLength(2);

    await run(() => data().updateSimulatorTradeInAdjustment('sta-1', { model: '', amountDelta: -250 }));
    expect(writesTo('simulator_trade_in_adjustments')[1].payload).toEqual({ model: null, amount_delta: -250 });
    expect(data().simulatorTradeInAdjustments[0]).toMatchObject({ amountDelta: -250, model: '' });

    await run(() => data().removeSimulatorTradeInAdjustment('sta-1'));
    expect(data().simulatorTradeInAdjustments.map((item) => item.id)).not.toContain('sta-1');
  });

  it('propagates simulator write errors', async () => {
    await renderLoaded();
    state.failures['simulator_trade_in_values:delete'] = { message: 'nope' };
    await expect(run(() => data().removeSimulatorTradeInValue('stv-1'))).rejects.toEqual({ message: 'nope' });
    expect(data().simulatorTradeInValues).toHaveLength(1);
  });
});

describe('DataProvider sellers, stores and catalog actions (characterization)', () => {
  it('adds, updates and removes sellers', async () => {
    await renderLoaded();
    await run(() => data().addSeller({ id: '', name: 'Bia', email: '', authUserId: '', storeId: '', totalSales: 0 } as never));
    expect(writesTo('sellers')[0].payload).toEqual({ id: 'sel-new', name: 'Bia', email: null, auth_user_id: null, store_id: null, total_sales: 0 });
    expect(data().sellers.map((seller) => seller.name)).toEqual(['Ana', 'Bia']);

    await run(() => data().updateSeller('sel-1', { email: '', totalSales: 5 }));
    expect(writesTo('sellers')[1].payload).toEqual({ email: null, total_sales: 5 });
    expect(data().sellers[0]).toMatchObject({ email: '', totalSales: 5 });

    await run(() => data().removeSeller('sel-1'));
    expect(data().sellers.map((seller) => seller.id)).toEqual(['sel-new']);
  });

  it('throws when adding or updating a seller fails, keeping local state untouched', async () => {
    await renderLoaded();
    state.failures['sellers:insert'] = { message: 'dup' };
    state.failures['sellers:update'] = { message: 'denied' };
    await expect(run(() => data().addSeller({ id: 'x', name: 'X', email: '', totalSales: 0 } as never))).rejects.toEqual({ message: 'dup' });
    await expect(run(() => data().updateSeller('sel-1', { name: 'Outro' }))).rejects.toEqual({ message: 'denied' });
    expect(data().sellers.map((seller) => seller.name)).toEqual(['Ana']);
  });

  it('throws when removing a seller fails', async () => {
    await renderLoaded();
    state.failures['sellers:delete'] = { message: 'fk' };
    await expect(run(() => data().removeSeller('sel-1'))).rejects.toEqual({ message: 'fk' });
    expect(data().sellers).toHaveLength(1);
  });

  it('adds, updates and removes stores, throwing on errors', async () => {
    await renderLoaded();
    await run(() => data().addStore({ id: '', name: 'Loja 2', city: 'Sobral' }));
    expect(writesTo('stores')[0].payload).toEqual({ id: 'st-new', name: 'Loja 2', city: 'Sobral' });
    expect(data().stores.map((store) => store.id)).toEqual(['store-1', 'st-new']);

    await run(() => data().updateStore('store-1', { city: 'Caucaia' }));
    expect(writesTo('stores')[1].payload).toEqual({ city: 'Caucaia' });
    expect(data().stores[0].city).toBe('Caucaia');

    await run(() => data().removeStore('st-new'));
    expect(data().stores.map((store) => store.id)).toEqual(['store-1']);

    state.failures['stores:update'] = { message: 'x' };
    await expect(run(() => data().updateStore('store-1', { city: 'Y' }))).rejects.toEqual({ message: 'x' });
  });

  it('returns an existing catalog entry case-insensitively and inserts new ones trimmed', async () => {
    await renderLoaded();
    const existing = await run(() => data().addDeviceCatalogItem({ type: DeviceType.IPHONE, model: ' iphone 14 ', color: 'AZUL' }));
    expect(existing.id).toBe('dev-1');
    expect(writesTo('device_catalog')).toHaveLength(0);

    const created = await run(() => data().addDeviceCatalogItem({ type: DeviceType.IPHONE, model: ' iPhone 16 ', color: ' Preto ' }));
    expect(created).toEqual({ id: 'dev-new', type: DeviceType.IPHONE, model: 'iPhone 16', color: 'Preto' });
    expect(data().deviceCatalog[0].id).toBe('dev-new');

    await expect(run(() => data().addDeviceCatalogItem({ type: DeviceType.IPHONE, model: '  ', color: '' })))
      .rejects.toThrow('Modelo é obrigatório.');
  });
});

describe('DataProvider parts and costs actions (characterization)', () => {
  it('adds a part upper-cased, keeps the list sorted and logs the event', async () => {
    await renderLoaded({ finance: true });
    const part = await run(() => data().addPart({ name: ' cabo ', quantity: 3, unitCost: 10 }));

    expect(writesTo('parts_inventory')[0].payload).toEqual({ id: 'part-new', name: 'CABO', quantity: 3, unit_cost: 10 });
    expect(part).toMatchObject({ id: 'part-new', name: 'CABO', quantity: 3, unitCost: 10 });
    expect(data().partsInventory.map((item) => item.name)).toEqual(['BATERIA', 'CABO', 'TELA']);
    expect(eventNames()).toEqual(['part_created']);
  });

  it('validates part inputs before writing', async () => {
    await renderLoaded({ finance: true });
    await expect(run(() => data().addPart({ name: ' ', quantity: 1, unitCost: 1 }))).rejects.toThrow('Informe o nome da peça.');
    await expect(run(() => data().addPart({ name: 'a', quantity: -1, unitCost: 1 }))).rejects.toThrow('Quantidade inválida.');
    await expect(run(() => data().addPart({ name: 'a', quantity: 1, unitCost: Number.NaN }))).rejects.toThrow('Custo unitário inválido.');
    await expect(run(() => data().updatePart('part-b', { quantity: -2 }))).rejects.toThrow('Quantidade inválida.');
    await expect(run(() => data().updatePart('part-b', { unitCost: -2 }))).rejects.toThrow('Custo unitário inválido.');
    await expect(run(() => data().updatePart('part-b', { name: '  ' }))).rejects.toThrow('Informe o nome da peça.');
    expect(writesTo('parts_inventory')).toHaveLength(0);
  });

  it('updates and removes parts', async () => {
    await renderLoaded({ finance: true });
    await run(() => data().updatePart('part-b', { name: 'zbateria', quantity: 4 }));
    expect(writesTo('parts_inventory')[0]).toMatchObject({ op: 'update', payload: { name: 'ZBATERIA', quantity: 4 }, filters: { id: 'part-b' } });
    expect(data().partsInventory.map((item) => item.name)).toEqual(['TELA', 'ZBATERIA']);

    await run(() => data().removePart('part-t'));
    expect(data().partsInventory.map((item) => item.id)).toEqual(['part-b']);
    expect(eventNames()).toEqual(['part_updated', 'part_removed']);
  });

  it('consumes a part as a stock item cost, decrementing the part and recording cost history', async () => {
    await renderLoaded({ finance: true });
    const cost = await run(() => data().addPartCostToItem('stk-1', 'part-b', 2));

    expect(cost).toMatchObject({ id: 'cost-new', description: 'Peça: BATERIA x2', amount: 160 });
    expect(writesTo('costs')[0].payload).toMatchObject({ id: 'cost-new', stock_item_id: 'stk-1', part_id: 'part-b', part_quantity: 2, amount: 160 });
    expect(writesTo('parts_inventory')[0]).toMatchObject({ op: 'update', payload: { quantity: 3 }, filters: { id: 'part-b' } });
    expect(data().partsInventory.find((item) => item.id === 'part-b')?.quantity).toBe(3);
    expect(writesTo('cost_history')[0]).toMatchObject({ op: 'insert', payload: expect.objectContaining({ model: 'iPhone 14', description: 'Peça: BATERIA x2', count: 1 }) });
  });

  it('rejects invalid part consumption and rolls back the cost when the part update fails', async () => {
    await renderLoaded({ finance: true });
    await expect(run(() => data().addPartCostToItem('stk-1', 'part-b', 0))).rejects.toThrow('Quantidade de peça inválida.');
    await expect(run(() => data().addPartCostToItem('stk-1', 'missing', 1))).rejects.toThrow('Peça não encontrada.');
    await expect(run(() => data().addPartCostToItem('stk-1', 'part-t', 3))).rejects.toThrow('Quantidade solicitada maior que o estoque da peça.');

    state.failures['parts_inventory:update'] = { message: 'lock' };
    await expect(run(() => data().addPartCostToItem('stk-1', 'part-t', 1))).rejects.toEqual({ message: 'lock' });
    expect(writesTo('costs').map((write) => write.op)).toEqual(['insert', 'delete']);
  });

  it('adds a manual cost and increments an existing cost history entry', async () => {
    await renderLoaded({ finance: true });
    await run(() => data().addCostToItem('stk-1', { id: 'cost-x', description: 'Película', amount: 25, date: '2026-01-05' }));

    expect(writesTo('costs')[0].payload).toEqual({ id: 'cost-x', stock_item_id: 'stk-1', description: 'Película', amount: 25, date: '2026-01-05' });
    expect(writesTo('cost_history')[0]).toMatchObject({ op: 'update', payload: expect.objectContaining({ amount: 25, count: 4 }), filters: { id: 'costh-1' } });
    expect(data().getCostHistoryByModel('iPhone 14').map((item) => item.id)).toEqual(['costh-1']);
  });

  it('removes a cost through the RPC and reloads the parts inventory', async () => {
    state.rows.stock_items[0].costs = [{ id: 'cost-1', description: 'Tela', amount: 300, date: 'd' }];
    await renderLoaded({ finance: true });
    await run(() => data().removeCostFromItem('stk-1', 'cost-1'));

    expect(state.rpcCalls).toContainEqual({ fn: 'remove_stock_item_cost', args: { p_cost_id: 'cost-1' } });
    expect(data().stock[0].costs).toEqual([]);
    expect(state.reads.map((read) => read.table)).toContain('parts_inventory');
    expect(eventNames()).toEqual(['inventory_item_cost_removed']);
  });
});

describe('DataProvider creditors and payable debts actions (characterization)', () => {
  it('adds, updates and removes creditors (CURRENT BEHAVIOR: update trims only the DB name, not the local one)', async () => {
    await renderLoaded({ finance: true });
    const creditor = await run(() => data().addCreditor({ name: ' Casa ', document: '', phone: '', email: '', notes: '' } as never));
    expect(writesTo('creditors')[0].payload).toEqual({
      id: 'cred-new', name: 'Casa', document: null, document_type: null, phone: null, email: null, notes: null
    });
    expect(creditor.name).toBe('Casa');
    expect(data().creditors.map((item) => item.name)).toEqual(['Agiota', 'Banco', 'Casa']);

    await run(() => data().updateCreditor('cred-2', { name: ' Novo ', phone: '' }));
    expect(writesTo('creditors')[1].payload).toEqual({ name: 'Novo', phone: null });
    expect(data().creditors.find((item) => item.id === 'cred-2')?.name).toBe(' Novo ');

    await run(() => data().removeCreditor('cred-new'));
    expect(data().creditors.map((item) => item.id)).not.toContain('cred-new');
  });

  it('refuses to remove a creditor with open payable debts', async () => {
    await renderLoaded({ finance: true });
    await expect(run(() => data().removeCreditor('cred-1'))).rejects.toThrow('Credor possui dívidas em aberto. Quite as dívidas antes de excluir.');
    expect(writesTo('creditors')).toHaveLength(0);
  });

  it('adds a payable debt from the creditor snapshot and reloads transactions', async () => {
    await renderLoaded({ finance: true });
    const debt = await run(() => data().addPayableDebt({ creditorId: 'cred-1', amount: 300, account: 'Cofre', installmentsTotal: 2.7, dueDate: '2026-02-01' }));

    expect(writesTo('payable_debts')[0].payload).toEqual({
      id: 'pdbt-new', creditor_id: 'cred-1', creditor_name: 'Banco', creditor_document: '123', creditor_phone: '859',
      original_amount: 300, remaining_amount: 300, status: 'Aberta', due_date: '2026-02-01', first_due_date: '2026-02-01',
      installments_total: 2, notes: null, source: 'manual', entry_account: 'Cofre'
    });
    expect(debt.id).toBe('pdbt-new');
    expect(data().payableDebts[0].id).toBe('pdbt-new');
    expect(state.reads.some((read) => read.table === 'transactions')).toBe(true);
    expect(eventNames()).toEqual(['payable_debt_created']);
  });

  it('validates payable debt creation', async () => {
    await renderLoaded({ finance: true });
    await expect(run(() => data().addPayableDebt({ creditorId: 'cred-1', amount: 0, account: 'Cofre' }))).rejects.toThrow('Informe um valor de dívida maior que zero.');
    await expect(run(() => data().addPayableDebt({ creditorId: 'cred-1', amount: 1, account: '' as never }))).rejects.toThrow('Selecione a conta que receberá o valor da dívida.');
    await expect(run(() => data().addPayableDebt({ creditorId: 'nope', amount: 1, account: 'Cofre' }))).rejects.toThrow('Credor não encontrado.');
  });

  it('updates a payable debt amount, resetting the remaining only when nothing was paid', async () => {
    await renderLoaded({ finance: true });
    await run(() => data().updatePayableDebt('pdbt-fresh', { amount: 250, notes: '' }));
    expect(writesTo('payable_debts')[0].payload).toEqual({ original_amount: 250, remaining_amount: 250, notes: null });

    await run(() => data().updatePayableDebt('pdbt-open', { amount: 600, firstDueDate: '2026-03-01', installmentsTotal: 0 }));
    expect(writesTo('payable_debts')[1].payload).toEqual({ original_amount: 600, first_due_date: '2026-03-01', due_date: '2026-03-01', installments_total: null });
    expect(data().payableDebts.find((item) => item.id === 'pdbt-open')?.originalAmount).toBe(600);
    expect(eventNames()).toEqual(['payable_debt_updated', 'payable_debt_updated']);
  });

  it('validates payable debt updates and skips empty patches', async () => {
    await renderLoaded({ finance: true });
    await expect(run(() => data().updatePayableDebt('missing', {}))).rejects.toThrow('Dívida não encontrada.');
    await expect(run(() => data().updatePayableDebt('pdbt-open', { amount: -1 }))).rejects.toThrow('Informe um valor válido.');
    await expect(run(() => data().updatePayableDebt('pdbt-open', { amount: 50 }))).rejects.toThrow('O valor não pode ser menor que o total já pago.');
    await run(() => data().updatePayableDebt('pdbt-open', {}));
    expect(writesTo('payable_debts')).toHaveLength(0);
  });

  it('removes a payable debt without payments together with its entry transaction', async () => {
    state.rows.transactions.push({ id: 'trx-fresh', type: 'IN', category: 'Empréstimo', amount: 200, date: '2026-01-02', description: 'E', account: 'Cofre', payable_debt_id: 'pdbt-fresh' });
    await renderLoaded({ finance: true });
    await run(() => data().removePayableDebt('pdbt-fresh'));

    expect(data().payableDebts.map((item) => item.id)).toEqual(['pdbt-open']);
    expect(data().transactions.map((item) => item.id)).not.toContain('trx-fresh');
    await expect(run(() => data().removePayableDebt('pdbt-open'))).rejects.toThrow('Estorne todos os pagamentos antes de excluir a dívida.');
  });

  it('registers a payable debt payment and refreshes the debt', async () => {
    await renderLoaded({ finance: true });
    await run(() => data().addPayableDebtPayment({ payableDebtId: 'pdbt-fresh', amount: 50, paymentMethod: 'Pix', account: 'Cofre', paidAt: '2026-01-09T00:00:00.000Z' }));

    expect(writesTo('payable_debt_payments')[0].payload).toEqual({
      id: 'pdpm-new', payable_debt_id: 'pdbt-fresh', amount: 50, payment_method: 'Pix', account: 'Cofre', paid_at: '2026-01-09T00:00:00.000Z',
      notes: null, attachment_path: null, attachment_mime: null, attachment_name: null, attachment_size: null
    });
    expect(data().payableDebtPayments[0].id).toBe('pdpm-new');
    expect(eventNames()).toEqual(['payable_debt_payment_registered']);
    await expect(run(() => data().addPayableDebtPayment({ payableDebtId: 'pdbt-fresh', amount: 0, paymentMethod: 'Pix', account: 'Cofre' })))
      .rejects.toThrow('Informe um valor maior que zero.');
  });

  it('reverts a payable payment, dropping its transaction and refreshing the debt', async () => {
    await renderLoaded({ finance: true });
    await run(() => data().revertPayableDebtPayment('pdpm-1'));

    expect(writesTo('payable_debt_payments')[0]).toMatchObject({ op: 'delete', filters: { id: 'pdpm-1' } });
    expect(data().payableDebtPayments.map((item) => item.id)).toEqual(['pdpm-0']);
    expect(data().transactions.map((item) => item.id)).not.toContain('trx-pay');
    expect(eventNames()).toEqual(['payable_debt_payment_reverted']);
  });

  it('lists payments of a payable debt newest first', async () => {
    await renderLoaded({ finance: true });
    expect(data().getPayableDebtPayments('pdbt-open').map((item) => item.id)).toEqual(['pdpm-1', 'pdpm-0']);
  });
});

describe('DataProvider financial category actions (characterization)', () => {
  it('adds, updates and removes categories', async () => {
    await renderLoaded({ finance: true });
    await run(() => data().addFinancialCategory({ name: 'Luz', type: 'OUT', isDefault: false }));
    expect(writesTo('finance_categories')[0].payload).toEqual({ id: 'fcat-new', name: 'Luz', type: 'OUT', is_default: false });
    expect(data().financialCategories.map((item) => item.name)).toEqual(['Aluguel', 'Luz']);

    await run(() => data().updateFinancialCategory('fcat-1', { name: 'Aluguel loja' }));
    expect(writesTo('finance_categories')[1].payload).toEqual({ name: 'Aluguel loja' });
    expect(data().financialCategories[0].name).toBe('Aluguel loja');

    await run(() => data().removeFinancialCategory('fcat-1'));
    expect(data().financialCategories.map((item) => item.id)).toEqual(['fcat-new']);
  });

  it('keeps category action identities stable across renders', async () => {
    await renderLoaded({ finance: true });
    const before = data().addFinancialCategory;
    await run(() => data().addPart({ name: 'Cola', quantity: 1, unitCost: 1 }));
    expect(data().addFinancialCategory).toBe(before);
  });
});

describe('DataProvider customer actions (characterization)', () => {
  const seedCustomers = () => {
    state.rows.customers = [
      { id: 'cust-1', name: 'MARIA', cpf: '123.456.789-00', phone: '(85) 99999-0000', alternative_phone: null, email: '', birth_date: null, purchases: 1, total_spent: 100 }
    ];
  };

  it('adds a customer with the name upper-cased and nullable fields nulled', async () => {
    await renderLoaded();
    await run(() => data().addCustomer({ id: '', name: ' joão ', cpf: '', phone: '85', alternativePhone: '', email: 'j@x', birthDate: '', purchases: 0, totalSpent: 0 }));

    expect(writesTo('customers')[0].payload).toEqual({
      id: 'cust-new', name: 'JOÃO', cpf: null, phone: '85', alternative_phone: null, email: 'j@x', birth_date: null, purchases: 0, total_spent: 0
    });
    expect(data().customers.map((customer) => customer.name)).toEqual(['JOÃO']);
  });

  it('retries the insert with the legacy birth date column format', async () => {
    await renderLoaded();
    state.failOnce['customers:insert'] = { message: 'invalid input syntax for type date: "03-15"' };
    await run(() => data().addCustomer({ id: 'c9', name: 'Ana', cpf: '', phone: '1', email: '', birthDate: '03-15', purchases: 0, totalSpent: 0 }));

    expect(writesTo('customers').map((write) => (write.payload as Row).birth_date)).toEqual(['03-15', '2000-03-15']);
    expect(data().customers).toHaveLength(1);
  });

  it('updates only provided fields, upper-casing the name locally and in the database', async () => {
    seedCustomers();
    await renderLoaded();
    await run(() => data().updateCustomer('cust-1', { name: ' maria silva ', cpf: '', totalSpent: 300 }));

    expect(writesTo('customers')[0]).toMatchObject({ op: 'update', payload: { name: 'MARIA SILVA', cpf: null, total_spent: 300 }, filters: { id: 'cust-1' } });
    expect(data().customers[0]).toMatchObject({ name: 'MARIA SILVA', cpf: '', totalSpent: 300 });
  });

  it('throws when removing a customer fails, keeping the customer', async () => {
    seedCustomers();
    await renderLoaded();
    state.failures['customers:delete'] = { message: 'fk' };
    await expect(run(() => data().removeCustomer('cust-1'))).rejects.toEqual({ message: 'fk' });
    expect(data().customers).toHaveLength(1);

    delete state.failures['customers:delete'];
    await run(() => data().removeCustomer('cust-1'));
    expect(data().customers).toEqual([]);
  });

  it('findOrCreateCustomer returns a local match without querying', async () => {
    seedCustomers();
    await renderLoaded();
    const found = await run(() => data().findOrCreateCustomer({ name: 'Outro nome', cpf: '12345678900' }));
    expect(found.id).toBe('cust-1');
    expect(state.reads).toHaveLength(0);
  });

  it('findOrCreateCustomer adopts the remote list when the match only exists remotely', async () => {
    await renderLoaded();
    seedCustomers();
    const found = await run(() => data().findOrCreateCustomer({ name: 'x', phone: '85999990000' }));
    expect(found.id).toBe('cust-1');
    expect(data().customers.map((customer) => customer.id)).toEqual(['cust-1']);
    expect(writesTo('customers')).toHaveLength(0);
  });

  it('findOrCreateCustomer creates a new customer when nothing matches', async () => {
    await renderLoaded();
    const created = await run(() => data().findOrCreateCustomer({ name: ' novo cliente ' }));
    expect(writesTo('customers')[0].payload).toEqual({
      id: 'cust-new', name: 'NOVO CLIENTE', cpf: null, phone: '', alternative_phone: null, email: '', birth_date: null, purchases: 0, total_spent: 0
    });
    expect(created.name).toBe('NOVO CLIENTE');
    expect(data().customers.map((customer) => customer.id)).toEqual(['cust-new']);
  });
});

describe('DataProvider load failures (characterization of swallowed errors)', () => {
  it('CURRENT BEHAVIOR: a thrown bootstrap load is only logged; loading ends with empty data', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.throwingTables.add('stock_items');
    render(<DataProvider><Probe /></DataProvider>);

    await waitFor(() => expect(data().loading).toBe(false));
    expect(data().stock).toEqual([]);
    expect(data().sellers).toEqual([]);
    expect(consoleError).toHaveBeenCalledWith('Error bootstrapping data:', expect.any(TypeError));
    consoleError.mockRestore();
  });

  it('CURRENT BEHAVIOR: a thrown full refresh is only logged and keeps the previous data', async () => {
    await renderLoaded();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.throwingTables.add('stock_items');

    await run(() => data().refreshData());

    expect(data().loading).toBe(false);
    expect(data().stock.map((item) => item.id)).toEqual(['stk-1']);
    expect(consoleError).toHaveBeenCalledWith('Error fetching data:', expect.any(TypeError));
    consoleError.mockRestore();
  });
});
