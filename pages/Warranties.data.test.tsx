import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Warranties from './Warranties';
import { Condition } from '../types';
import { createSupabaseChainMock } from '../tests/supabaseChainMock';

vi.mock('../contexts/PermissionsContext', () => ({
  usePermissions: () => ({ can: () => true }),
}));

const db = createSupabaseChainMock(() => ({ data: null, error: null }));
const getSessionMock = vi.fn();
const refreshSessionMock = vi.fn();
const fetchMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
const refreshDataMock = vi.fn();
const updateCustomerMock = vi.fn();
const updateStockItemMock = vi.fn();

vi.mock('../services/dataContext', () => ({
  useData: () => ({
    customers: [{ id: 'cust-1', name: 'Cliente Teste', cpf: '', phone: '88999990000', email: '' }],
    sellers: [{ id: 'sel-1', name: 'Vendedor Teste', storeId: 'store-1' }],
    stores: [{ id: 'store-1', name: 'Matriz', city: 'Fortaleza' }],
    addCustomer: vi.fn(),
    addStockItem: vi.fn(),
    removeStockItem: vi.fn(),
    addSale: vi.fn(),
    updateCustomer: updateCustomerMock,
    updateStockItem: updateStockItemMock,
    refreshData: refreshDataMock,
    sales: [{
      id: 'sale-1',
      customerId: 'cust-1',
      sellerId: 'sel-1',
      items: [{ id: 'stk-1', model: 'iPhone 15', capacity: '256 GB', color: 'Azul', imei: '123456789012345', condition: Condition.USED }],
      paymentMethods: [{ type: 'Pix', amount: 5000 }],
      tradeInValue: 0,
      discount: 0,
      total: 5000,
      // Horário local, para o dia da venda ser 01/06 em qualquer fuso da máquina.
      date: new Date(2026, 5, 1, 15).toISOString(),
      warrantyExpiresAt: new Date(2026, 8, 1, 15).toISOString(),
    }],
  }),
}));

vi.mock('../services/supabase', () => ({
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'sb_publishable_test',
  supabase: {
    from: (table: string) => db.from(table),
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
      refreshSession: (...args: unknown[]) => refreshSessionMock(...args),
    },
  },
}));

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,qr') },
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => ({ success: toastSuccessMock, error: toastErrorMock, info: vi.fn(), dismiss: vi.fn(), clear: vi.fn() }),
}));

const NOW_SECONDS = Math.floor(new Date('2026-07-01T12:00:00.000Z').getTime() / 1000);

describe('Warranties — acesso a dados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-07-01T12:00:00.000Z'));
    db.reset();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: vi.fn().mockResolvedValue({ publicUrl: 'https://app/#/warranties/1' }) });
    getSessionMock.mockResolvedValue({ data: { session: { access_token: 'jwt-token', expires_at: NOW_SECONDS + 3600 } }, error: null });
    refreshSessionMock.mockResolvedValue({ data: { session: { access_token: 'jwt-refreshed', expires_at: NOW_SECONDS + 3600 } }, error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sessão a menos de 30s de expirar renova o token antes de gerar o link', async () => {
    getSessionMock.mockResolvedValue({ data: { session: { access_token: 'jwt-old', expires_at: NOW_SECONDS + 10 } }, error: null });
    const user = userEvent.setup();
    render(<Warranties />);

    await user.click(screen.getByRole('button', { name: /Ver Certificado/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.supabase.co/functions/v1/warranty-link-create');
    expect(init).toEqual({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: 'sb_publishable_test', Authorization: 'Bearer jwt-refreshed' },
      body: JSON.stringify({ saleId: 'sale-1' }),
    });
  });

  it('erro da função vira a mensagem do QR', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: vi.fn().mockResolvedValue({ error: 'Sem acesso' }) });
    const user = userEvent.setup();
    render(<Warranties />);

    await user.click(screen.getByRole('button', { name: /Ver Certificado/i }));

    expect(await screen.findByText('Sem acesso')).toBeInTheDocument();
  });

  it('renovação recusada vira sessão expirada', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null }, error: null });
    refreshSessionMock.mockResolvedValue({ data: { session: null }, error: { message: 'no' } });
    const user = userEvent.setup();
    render(<Warranties />);

    await user.click(screen.getByRole('button', { name: /Ver Certificado/i }));

    expect(await screen.findByText('Sessao expirada. Faca login novamente.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('apagar garantia zera warranty_expires_at da venda', async () => {
    const user = userEvent.setup();
    render(<Warranties />);

    await user.click(screen.getByRole('button', { name: /Gerenciar garantia/i }));
    await user.click(screen.getByRole('button', { name: /Apagar garantia/i }));
    const dialog = await screen.findByRole('dialog', { name: /Apagar garantia/i });
    await user.click(within(dialog).getByRole('button', { name: /Apagar garantia/i }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Garantia removida com sucesso.'));
    expect(db.callsTo('sales')[0].ops).toEqual([
      ['update', [{ warranty_expires_at: null }]],
      ['eq', ['id', 'sale-1']],
    ]);
  });

  it('editar garantia grava data da venda e vencimento na venda', async () => {
    const user = userEvent.setup();
    render(<Warranties />);

    await user.click(screen.getByRole('button', { name: /Gerenciar garantia/i }));
    await user.click(screen.getByRole('button', { name: /Editar garantia/i }));
    await user.click(await screen.findByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Garantia atualizada com sucesso.'));
    const [update, eq] = db.callsTo('sales')[0].ops;
    expect(update[0]).toBe('update');
    // Datas gravadas ao meio-dia local do dia escolhido (o ISO depende do fuso da máquina).
    const payload = update[1][0] as { date: string; warranty_expires_at: string };
    expect(Object.keys(payload).sort()).toEqual(['date', 'warranty_expires_at']);
    const localDay = (iso: string) => {
      const d = new Date(iso);
      return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()];
    };
    expect(localDay(payload.date)).toEqual([2026, 6, 1, 12]);
    expect(localDay(payload.warranty_expires_at)).toEqual([2026, 9, 1, 12]);
    expect(eq).toEqual(['eq', ['id', 'sale-1']]);
  });

  it('erro do banco ao editar mostra a mensagem padrão', async () => {
    db.setResolver(() => ({ data: null, error: { message: 'rls' } }));
    const user = userEvent.setup();
    render(<Warranties />);

    await user.click(screen.getByRole('button', { name: /Gerenciar garantia/i }));
    await user.click(screen.getByRole('button', { name: /Editar garantia/i }));
    await user.click(await screen.findByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Nao foi possivel atualizar a garantia.'));
    expect(refreshDataMock).not.toHaveBeenCalled();
  });
});
