import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CampaignsTab from './CampaignsTab';
import { createSupabaseChainMock, type ChainCall } from '../../tests/supabaseChainMock';

const db = createSupabaseChainMock();

vi.mock('../../services/supabase', () => ({
  supabase: { from: (table: string) => db.from(table) },
}));

const ERP = {
  sales: [{
    id: 'sale-1',
    storeId: 'store-a',
    customerId: 'c1',
    sellerId: 's1',
    items: [],
    tradeInValue: 0,
    discount: 0,
    total: 3000,
    paymentMethods: [],
    date: '2026-05-01T12:00:00.000Z',
    warrantyExpiresAt: null,
  }],
  customers: [{ id: 'c1', name: 'Ana', cpf: '', phone: '88999990000', email: '', purchases: 1, totalSpent: 3000 }],
  stock: [],
  stores: [{ id: 'store-b', name: 'Sobral' }, { id: 'store-a', name: 'Fortaleza' }],
};

vi.mock('../../services/dataContext', () => ({
  useData: () => ERP,
}));

vi.mock('../../hooks/useChartTheme', () => ({
  useChartTheme: () => ({
    isDark: false,
    gridColor: '#eee',
    axisColor: '#999',
    seriesPrimary: '#00f',
    tooltipBg: '#fff',
    tooltipText: '#000',
    tooltipContentStyle: {},
  }),
}));

const isInsert = (call: ChainCall) => call.ops[0]?.[0] === 'insert';
const reads = (table: string) => db.callsTo(table).filter((call) => !isInsert(call));

describe('CampaignsTab — acesso a dados do CRM', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-24T12:00:00.000Z'));
    db.reset();
    db.setResolver(() => ({ data: [], error: null }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('lê broadcasts, destinatários e leads da 1ª loja por nome com os mesmos limites', async () => {
    render(<CampaignsTab periodDays={30} />);

    expect(await screen.findByText(/Nenhum broadcast no período/)).toBeInTheDocument();
    expect(reads('crm_broadcasts')[0].ops).toEqual([
      ['select', ['id,name,status,scheduled_for,sent_at,created_at']],
      ['eq', ['store_id', 'store-a']],
      ['order', ['created_at', { ascending: false }]],
      ['limit', [200]],
    ]);
    expect(reads('crm_broadcast_recipients')[0].ops).toEqual([
      ['select', ['broadcast_id,status']],
      ['eq', ['store_id', 'store-a']],
      ['limit', [5000]],
    ]);
    expect(reads('crm_leads')[0].ops).toEqual([
      ['select', ['id,source,source_campaign_title,utm_source,utm_campaign,created_at']],
      ['eq', ['store_id', 'store-a']],
      ['order', ['created_at', { ascending: false }]],
      ['limit', [2000]],
    ]);
  });

  it('falha de leitura degrada para o aviso, sem quebrar a aba', async () => {
    db.setResolver((call) => call.table === 'crm_leads' ? { data: null, error: { message: 'rls' } } : { data: [], error: null });

    render(<CampaignsTab periodDays={30} />);

    expect(await screen.findByText(/Não foi possível carregar os dados de campanhas do CRM agora/)).toBeInTheDocument();
  });

  it('salva rascunho de broadcast para clientes e recarrega os dados do CRM', async () => {
    render(<CampaignsTab periodDays={30} />);
    await screen.findByText(/Nenhum broadcast no período/);

    fireEvent.click(screen.getAllByRole('button', { name: /Criar rascunho CRM/ })[0]);
    fireEvent.change(await screen.findByLabelText('Nome da Campanha'), { target: { value: 'Volta' } });
    fireEvent.change(screen.getByLabelText('Público-alvo no CRM'), { target: { value: 'customers' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Rascunho/ }));

    expect(await screen.findByText('Campanha criada como rascunho no CRM.')).toBeInTheDocument();
    const insert = db.callsTo('crm_broadcasts').find(isInsert);
    expect(insert?.ops).toEqual([['insert', [{
      store_id: 'store-a',
      name: 'Volta',
      message_template: 'Olá! Tudo bem? Temos uma oportunidade incrível para você no iPhoneRepasse Pro.',
      recipient_filters: { is_customer: true },
      status: 'draft',
    }]]]);
    await waitFor(() => expect(reads('crm_broadcasts')).toHaveLength(2));
  });

  it('erro do banco ao salvar mostra a mensagem genérica', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<CampaignsTab periodDays={30} />);
    await screen.findByText(/Nenhum broadcast no período/);
    db.setResolver((call) => isInsert(call) ? { data: null, error: { message: 'rls' } } : { data: [], error: null });

    fireEvent.click(screen.getAllByRole('button', { name: /Criar rascunho CRM/ })[0]);
    fireEvent.change(await screen.findByLabelText('Nome da Campanha'), { target: { value: 'Volta' } });
    fireEvent.change(screen.getByLabelText('Público-alvo no CRM'), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Rascunho/ }));

    expect(await screen.findByText('Não foi possível salvar o rascunho. Verifique a conexão e tente novamente.')).toBeInTheDocument();
  });
});
