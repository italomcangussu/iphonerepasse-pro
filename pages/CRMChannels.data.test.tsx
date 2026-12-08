import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CRMChannels from './CRMChannels';
import { createSupabaseChainMock, type ChainCall } from '../tests/supabaseChainMock';

const db = createSupabaseChainMock();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
const toastConfirmMock = vi.fn();
const getSessionMock = vi.fn();
const refreshSessionMock = vi.fn();
const fetchMock = vi.fn();
const removeChannelMock = vi.fn();
const realtime = {
  name: '',
  filter: null as unknown,
  handler: null as null | (() => void),
  subscription: { id: 'sub-1' },
};

vi.mock('../components/crm/useCRMStore', () => ({
  useCRMStore: () => ({ selectedStoreId: 'store-1' }),
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => ({ success: toastSuccessMock, error: toastErrorMock, confirm: toastConfirmMock }),
}));

vi.mock('../services/supabase', () => ({
  supabaseUrl: 'https://proj.supabase.co',
  supabaseAnonKey: 'anon-key',
  supabase: {
    from: (table: string) => db.from(table),
    channel: (name: string) => {
      realtime.name = name;
      return {
        on: (_type: string, filter: unknown, handler: () => void) => {
          realtime.filter = filter;
          realtime.handler = handler;
          return { subscribe: () => realtime.subscription };
        },
      };
    },
    removeChannel: (...args: unknown[]) => removeChannelMock(...args),
    auth: {
      getSession: (...args: unknown[]) => getSessionMock(...args),
      refreshSession: (...args: unknown[]) => refreshSessionMock(...args),
    },
  },
}));

const INSTAGRAM_ROW = {
  id: 'ch-ig',
  store_id: 'store-1',
  name: 'Insta Loja',
  provider: 'instagram_official',
  is_active: true,
  use_for_manual: true,
  use_for_automation: true,
  ai_entry_mode: 'inherit',
  inbound_funnel_stage: 'new_lead',
  instagram_username: 'loja',
  created_at: '2026-07-01T10:00:00.000Z',
};

const UAZ_ROW = {
  id: 'ch-wa',
  store_id: 'store-1',
  name: 'Zap Loja',
  provider: 'uazapi',
  is_active: false,
  use_for_manual: true,
  use_for_automation: true,
  uaz_subdomain: 'iatende',
  uaz_instance_token: 'inst-token',
  uaz_instance_name: 'loja1',
  uaz_connection_status: 'disconnected',
  ai_entry_mode: 'force_ai',
  created_at: '2026-07-01T09:00:00.000Z',
};

const isWrite = (call: ChainCall) => call.ops.some(([m]) => ['insert', 'update', 'delete', 'upsert'].includes(m));
const reads = (table: string) => db.callsTo(table).filter((call) => !isWrite(call));
const writes = (table: string) => db.callsTo(table).filter(isWrite);

const resolver = (call: ChainCall) => {
  if (isWrite(call)) return { data: null, error: null };
  if (call.table === 'crm_channels') {
    const byId = call.ops.find(([m, a]) => m === 'eq' && a[0] === 'id');
    if (byId) return { data: [INSTAGRAM_ROW, UAZ_ROW].find((row) => row.id === byId[1][1]) ?? null, error: null };
    return { data: [INSTAGRAM_ROW, UAZ_ROW], error: null };
  }
  if (call.table === 'crm_ai_entry_settings') return { data: { fallback_mode: 'force_ai' }, error: null };
  if (call.table === 'crm_funnels') return { data: [{ id: 'f1', name: 'Vendas', store_id: 'store-1' }], error: null };
  if (call.table === 'crm_funnel_stages') return { data: [{ id: 'new_lead' }], error: null };
  return { data: [], error: null };
};

const rowOf = (name: string) => screen.getAllByText(name).map((el) => el.closest('tr')).find(Boolean) as HTMLElement;
const jsonResponse = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: vi.fn().mockResolvedValue(body) });

describe('CRMChannels — acesso a dados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.reset();
    db.setResolver(resolver);
    realtime.handler = null;
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(jsonResponse(200, { snapshot: null }));
    getSessionMock.mockResolvedValue({ data: { session: { access_token: 'jwt-session', expires_at: 9_999_999_999 } }, error: null });
    refreshSessionMock.mockResolvedValue({ data: { session: { access_token: 'jwt-fresh' } }, error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('carrega canais, padrão da loja, funis e etapas com as mesmas consultas e assina o realtime', async () => {
    const { unmount } = render(<CRMChannels />);

    await waitFor(() => expect(screen.getAllByText('Insta Loja').length).toBeGreaterThan(0));
    expect(reads('crm_channels')[0].ops).toEqual([['select', ['*']], ['order', ['created_at', { ascending: false }]]]);
    expect(reads('crm_ai_entry_settings')[0].ops).toEqual([
      ['select', ['fallback_mode']],
      ['eq', ['store_id', 'store-1']],
      ['maybeSingle', []],
    ]);
    expect(reads('crm_funnels')[0].ops).toEqual([
      ['select', ['id, name, store_id']],
      ['eq', ['funnel_type', 'sales']],
      ['eq', ['is_active', true]],
      ['order', ['created_at', { ascending: true }]],
    ]);
    expect(reads('crm_funnel_stages')[0].ops).toEqual([
      ['select', ['id']],
      ['eq', ['funnel_type', 'sales']],
      ['eq', ['is_active', true]],
      ['order', ['order', { ascending: true }]],
    ]);
    expect(realtime.name).toBe('crm-channels-live-status');
    expect(realtime.filter).toEqual({ event: 'UPDATE', schema: 'public', table: 'crm_channels' });

    unmount();
    expect(removeChannelMock).toHaveBeenCalledWith(realtime.subscription);
  });

  it('evento do realtime relê a lista sem pedir filtro', async () => {
    render(<CRMChannels />);
    await waitFor(() => expect(realtime.handler).not.toBeNull());
    await waitFor(() => expect(reads('crm_channels').length).toBeGreaterThan(0));
    const before = reads('crm_channels').length;

    realtime.handler?.();

    await waitFor(() => expect(reads('crm_channels').length).toBe(before + 1));
    expect(reads('crm_channels')[before].ops).toEqual([['select', ['*']], ['order', ['created_at', { ascending: false }]]]);
  });

  it('salva o padrão de entrada da loja com upsert por store_id', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-08-01T12:00:00.000Z'));
    render(<CRMChannels />);
    await waitFor(() => expect(screen.getAllByText('Insta Loja').length).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole('button', { name: 'Humano' }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Padrão de entrada atualizado.'));
    expect(writes('crm_ai_entry_settings')[0].ops).toEqual([
      ['upsert', [
        { store_id: 'store-1', is_enabled: true, fallback_mode: 'force_human', updated_at: '2026-08-01T12:00:00.000Z' },
        { onConflict: 'store_id' },
      ]],
    ]);
  });

  it('edita canal Instagram: update completo pelo id e relê o canal com maybeSingle', async () => {
    render(<CRMChannels />);
    await waitFor(() => expect(screen.getAllByText('Insta Loja').length).toBeGreaterThan(0));

    fireEvent.click(within(rowOf('Insta Loja')).getAllByRole('button')[1]);
    fireEvent.change(await screen.findByLabelText('Nome do Canal'), { target: { value: '  Insta Centro  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Canal' }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Canal CRM atualizado.'));
    const [update, eq] = writes('crm_channels')[0].ops;
    expect(eq).toEqual(['eq', ['id', 'ch-ig']]);
    expect(update).toEqual(['update', [{
      store_id: 'store-1',
      name: 'Insta Centro',
      provider: 'instagram_official',
      phone_number: '',
      is_active: true,
      is_admin_console: false,
      use_for_manual: true,
      use_for_automation: true,
      api_endpoint: null,
      api_key: null,
      uaz_subdomain: 'api',
      webhook_secret: null,
      ai_resume_webhook_url: null,
      ai_entry_mode: 'inherit',
      uaz_instance_token: null,
      uaz_admin_token: null,
      uaz_instance_name: null,
      uaz_webhook_id: null,
      uaz_connection_status: 'unknown',
      inbound_funnel_id: null,
      inbound_funnel_stage: 'new_lead',
      instagram_verify_token: null,
      instagram_ig_user_id: null,
      instagram_username: 'loja',
    }]]);
    await waitFor(() => expect(reads('crm_channels').some((c) => c.ops.some(([m]) => m === 'maybeSingle'))).toBe(true));
    const byId = reads('crm_channels').find((c) => c.ops.some(([m]) => m === 'maybeSingle'));
    expect(byId?.ops).toEqual([['select', ['*']], ['eq', ['id', 'ch-ig']], ['maybeSingle', []]]);
  });

  it('liga/desliga e remove canal pelo id', async () => {
    toastConfirmMock.mockResolvedValue(true);
    render(<CRMChannels />);
    await waitFor(() => expect(screen.getAllByText('Zap Loja').length).toBeGreaterThan(0));

    fireEvent.click(within(rowOf('Zap Loja')).getAllByRole('button')[0]);
    await waitFor(() => expect(writes('crm_channels')).toHaveLength(1));
    expect(writes('crm_channels')[0].ops).toEqual([['update', [{ is_active: true }]], ['eq', ['id', 'ch-wa']]]);

    fireEvent.click(within(rowOf('Zap Loja')).getAllByRole('button')[2]);
    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Canal removido.'));
    expect(writes('crm_channels')[1].ops).toEqual([['delete', []], ['eq', ['id', 'ch-wa']]]);
  });

  it('ações UAZAPI chamam crm-uaz-instance-admin com token renovado e repetem uma vez no 401', async () => {
    render(<CRMChannels />);
    await waitFor(() => expect(screen.getAllByText('Zap Loja').length).toBeGreaterThan(0));

    fireEvent.click(within(rowOf('Zap Loja')).getAllByRole('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://proj.supabase.co/functions/v1/crm-uaz-instance-admin');
    expect(init).toEqual({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: 'anon-key', Authorization: 'Bearer jwt-fresh' },
      // A consulta ao abrir usa o canal aberto (com o instance_name dele), não o formulário anterior.
      body: JSON.stringify({ action: 'status_instance', channelId: 'ch-wa', payload: { instance_name: 'loja1' } }),
    });

    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { error: 'jwt expired' }))
      .mockResolvedValueOnce(jsonResponse(200, { webhookUrl: 'https://hook' }));
    fireEvent.click(screen.getByRole('button', { name: /Configurar Webhook/ }));

    await waitFor(() => expect(toastSuccessMock).toHaveBeenCalledWith('Webhook sincronizado.'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ action: 'sync_webhook', channelId: 'ch-wa', payload: { instance_name: 'loja1' } });
  });

  it('erro da função UAZAPI vira toast com a mensagem devolvida', async () => {
    render(<CRMChannels />);
    await waitFor(() => expect(screen.getAllByText('Zap Loja').length).toBeGreaterThan(0));
    fireEvent.click(within(rowOf('Zap Loja')).getAllByRole('button')[1]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    fetchMock.mockResolvedValueOnce(jsonResponse(500, { message: 'provider down' }));
    fireEvent.click(screen.getByRole('button', { name: /Atualizar Status/ }));

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith('provider down'));
  });

  it('URL do webhook UAZ usa o domínio de functions com channel_id', async () => {
    render(<CRMChannels />);
    await waitFor(() => expect(screen.getAllByText('Zap Loja').length).toBeGreaterThan(0));

    fireEvent.click(within(rowOf('Zap Loja')).getAllByRole('button')[1]);

    expect(await screen.findByDisplayValue('https://proj.functions.supabase.co/crm-uaz-webhook-receiver?channel_id=ch-wa')).toBeInTheDocument();
  });
});
