import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CRMLeads from './CRMLeads';
import { createSupabaseChainMock } from '../tests/supabaseChainMock';

const db = createSupabaseChainMock(() => ({ data: [{ id: 'new_lead' }, { id: 'negociacao' }], error: null }));
const rpcMock = vi.fn();
const toastErrorMock = vi.fn();
const toastSuccessMock = vi.fn();

vi.mock('../services/dataContext', () => ({
  useData: () => ({ stores: [{ id: 'store-1', name: 'Fortaleza' }] }),
}));

vi.mock('../services/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpcMock(...args),
    from: (table: string) => db.from(table),
  },
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => ({ error: toastErrorMock, success: toastSuccessMock, info: vi.fn() }),
}));

vi.mock('../components/crm/CRMPageFrame', () => ({
  default: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <><h1>{title}</h1>{children}</>
  ),
}));

const LEAD = { id: 'lead-1', store_id: 'store-1', name: 'Maria', phone: '+5585999990000', is_customer: false, funnel_stage: 'new_lead' };

const defaultRpc = (fn: string, args: Record<string, unknown>) => {
  if (fn === 'search_leads') return Promise.resolve({ data: [LEAD], error: null });
  if (fn === 'get_lead_full_data') return Promise.resolve({ data: { success: true, lead: { id: args.p_lead_id, name: 'Maria' } }, error: null });
  return Promise.resolve({ data: null, error: null });
};

const searchCalls = () => rpcMock.mock.calls.filter(([fn]) => fn === 'search_leads').map(([, args]) => args);

describe('CRMLeads — acesso a dados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.reset();
    rpcMock.mockImplementation(defaultRpc);
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
  });

  it('carrega as etapas ativas do funil de vendas em ordem', async () => {
    render(<CRMLeads />);

    await waitFor(() => expect(db.callsTo('crm_funnel_stages')).toHaveLength(1));
    expect(db.callsTo('crm_funnel_stages')[0].ops).toEqual([
      ['select', ['id']],
      ['eq', ['funnel_type', 'sales']],
      ['eq', ['is_active', true]],
      ['order', ['order', { ascending: true }]],
    ]);
    expect(await screen.findByRole('option', { name: 'negociacao' })).toBeInTheDocument();
  });

  it('busca leads da loja sem filtros e depois com busca aparada, etapa e tipo', async () => {
    render(<CRMLeads />);
    await waitFor(() => expect(searchCalls()).toContainEqual({ p_store_id: 'store-1', p_filters: {}, p_limit: 100, p_offset: 0 }));
    await screen.findByRole('option', { name: 'negociacao' });

    fireEvent.change(screen.getByPlaceholderText('Buscar nome ou telefone'), { target: { value: '  maria ' } });
    fireEvent.change(screen.getByDisplayValue('Todas'), { target: { value: 'negociacao' } });
    fireEvent.change(screen.getByDisplayValue('Todos'), { target: { value: 'lead' } });

    await waitFor(() => expect(searchCalls()).toContainEqual({
      p_store_id: 'store-1',
      p_filters: { search: 'maria', funnel_stage: 'negociacao', is_customer: false },
      p_limit: 100,
      p_offset: 0,
    }));

    fireEvent.change(screen.getByDisplayValue('Leads'), { target: { value: 'customer' } });
    await waitFor(() => expect(searchCalls().at(-1)).toMatchObject({ p_filters: { is_customer: true } }));
  });

  it('aceita a resposta de search_leads embrulhada em items', async () => {
    rpcMock.mockImplementation((fn: string, args: Record<string, unknown>) => fn === 'search_leads'
      ? Promise.resolve({ data: { items: [{ ...LEAD, name: 'Embrulhada' }] }, error: null })
      : defaultRpc(fn, args));

    render(<CRMLeads />);

    expect((await screen.findAllByText('Embrulhada')).length).toBeGreaterThan(0);
  });

  it('marca como cliente com p_customer_id nulo e recarrega', async () => {
    render(<CRMLeads />);
    const button = await screen.findByRole('button', { name: /Marcar Cliente/ });

    fireEvent.click(button);

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Lead marcado como cliente.'));
    expect(rpcMock).toHaveBeenCalledWith('mark_lead_as_customer', { p_lead_id: 'lead-1', p_customer_id: null });
  });

  it('marcar cliente com success=false mostra o erro devolvido', async () => {
    rpcMock.mockImplementation((fn: string, args: Record<string, unknown>) => fn === 'mark_lead_as_customer'
      ? Promise.resolve({ data: { success: false, error: 'Lead sem telefone' }, error: null })
      : defaultRpc(fn, args));
    render(<CRMLeads />);

    fireEvent.click(await screen.findByRole('button', { name: /Marcar Cliente/ }));

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('Lead sem telefone'));
    expect(toastSuccessMock).not.toHaveBeenCalled();
  });

  it('move a etapa com as notas da tela', async () => {
    render(<CRMLeads />);
    const button = await screen.findByRole('button', { name: 'Negociacao' });

    fireEvent.click(button);

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Lead movido para etapa: negociacao.'));
    expect(rpcMock).toHaveBeenCalledWith('move_crm_lead_stage', {
      p_lead_id: 'lead-1',
      p_to_stage: 'negociacao',
      p_to_funnel_id: null,
      p_changed_by: null,
      p_notes: 'crm_leads_ui',
    });
  });

  it('erro em search_leads mostra a mensagem do banco', async () => {
    rpcMock.mockImplementation((fn: string, args: Record<string, unknown>) => fn === 'search_leads'
      ? Promise.resolve({ data: null, error: { message: 'timeout' } })
      : defaultRpc(fn, args));

    render(<CRMLeads />);

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('timeout'));
  });
});
