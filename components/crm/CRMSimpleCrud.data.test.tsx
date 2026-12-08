import type React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CRMSimpleCrud from './CRMSimpleCrud';
import { createSupabaseChainMock, type ChainCall } from '../../tests/supabaseChainMock';
import type { CrudField } from './CRMCrudField';

const db = createSupabaseChainMock();
const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), confirm: vi.fn(), dismiss: vi.fn(), clear: vi.fn() };

vi.mock('../../services/supabase', () => ({
  supabase: { from: (table: string) => db.from(table) },
}));

vi.mock('../ui/ToastProvider', () => ({
  useToast: () => toast,
}));

vi.mock('./useCRMStore', () => ({
  useCRMStore: () => ({ selectedStoreId: 'store-1' }),
}));

const ROW = { id: 'row-1', name: 'Script WhatsApp', priority: 3, channel_id: 'ch-1', store_id: 'store-1' };

const resolver = (call: ChainCall) => {
  if (call.ops.some(([m]) => m === 'insert' || m === 'update' || m === 'delete')) return { data: null, error: null };
  if (call.table === 'crm_channels') return { data: [{ id: 'ch-1', name: 'WhatsApp' }, { id: 'ch-2', name: null }], error: null };
  return { data: [ROW], error: null };
};

const FIELDS: CrudField[] = [
  { key: 'name', label: 'Nome', required: true },
  { key: 'priority', label: 'Prioridade', type: 'number' },
  {
    key: 'channel_id',
    label: 'Canal',
    type: 'lookup',
    lookup: { table: 'crm_channels', valueKey: 'id', labelKey: 'name', storeScoped: true, emptyLabel: 'Todos os canais' },
  },
];

const renderCrud = (props: Partial<React.ComponentProps<typeof CRMSimpleCrud>> = {}) =>
  render(
    <CRMSimpleCrud
      table="crm_scripts"
      title="Scripts"
      description="Cadastro"
      fields={FIELDS}
      columns={[{ key: 'name', label: 'Nome' }]}
      defaultValues={{ name: '', priority: '', channel_id: '' }}
      {...props}
    />,
  );

describe('CRMSimpleCrud — acesso a dados', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.reset();
    db.setResolver(resolver);
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  it('lista da loja com ordem padrão created_at desc e busca opções do lookup filtradas pela loja', async () => {
    renderCrud();

    await waitFor(() => expect(screen.getAllByText('Script WhatsApp').length).toBeGreaterThan(0));
    expect(db.callsTo('crm_scripts')[0].ops).toEqual([
      ['select', ['*']],
      ['eq', ['store_id', 'store-1']],
      ['order', ['created_at', { ascending: false }]],
    ]);
    await waitFor(() => expect(db.callsTo('crm_channels')).toHaveLength(1));
    expect(db.callsTo('crm_channels')[0].ops).toEqual([
      ['select', ['id, name']],
      ['eq', ['store_id', 'store-1']],
    ]);
    expect(await screen.findByRole('option', { name: 'ch-2' })).toBeInTheDocument();
  });

  it('sem loja obrigatória não filtra e respeita orderBy (ascending padrão false)', async () => {
    renderCrud({ requireStore: false, orderBy: { column: 'name' } });

    await waitFor(() => expect(db.callsTo('crm_scripts')).toHaveLength(1));
    expect(db.callsTo('crm_scripts')[0].ops).toEqual([
      ['select', ['*']],
      ['order', ['name', { ascending: false }]],
    ]);
  });

  it('cria com payload convertido por tipo e a coluna de loja configurada', async () => {
    renderCrud({ storeColumn: 'loja_id' });
    await waitFor(() => expect(screen.getAllByText('Script WhatsApp').length).toBeGreaterThan(0));

    fireEvent.change(screen.getByLabelText(/^Nome/), { target: { value: '  Novo  ' } });
    fireEvent.change(screen.getByLabelText(/^Prioridade/), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Registro criado.'));
    const insert = db.callsTo('crm_scripts').find((c) => c.ops[0][0] === 'insert');
    expect(insert?.ops).toEqual([['insert', [{ name: 'Novo', priority: 7, channel_id: null, loja_id: 'store-1' }]]]);
  });

  it('atualiza pelo id do registro em edição', async () => {
    renderCrud();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Editar registro' }).length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByRole('button', { name: 'Editar registro' })[0]);
    fireEvent.change(screen.getByLabelText(/^Prioridade/), { target: { value: '' } });
    const saveButton = screen.getAllByRole('button', { name: /Atualizar/ }).find((b) => b.className.includes('crm-btn-primary'));
    fireEvent.click(saveButton!);

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Registro atualizado.'));
    const update = db.callsTo('crm_scripts').find((c) => c.ops[0][0] === 'update');
    expect(update?.ops).toEqual([
      ['update', [{ name: 'Script WhatsApp', priority: null, channel_id: 'ch-1', store_id: 'store-1' }]],
      ['eq', ['id', 'row-1']],
    ]);
  });

  it('remove depois de confirmar e mostra a mensagem do banco quando falha', async () => {
    toast.confirm.mockResolvedValue(true);
    renderCrud();
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Remover registro' }).length).toBeGreaterThan(0));
    db.setResolver((call) => call.ops[0]?.[0] === 'delete' ? { data: null, error: { message: 'em uso' } } : resolver(call));

    fireEvent.click(screen.getAllByRole('button', { name: 'Remover registro' })[0]);

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('em uso'));
    const del = db.callsTo('crm_scripts').find((c) => c.ops[0][0] === 'delete');
    expect(del?.ops).toEqual([['delete', []], ['eq', ['id', 'row-1']]]);
  });
});
