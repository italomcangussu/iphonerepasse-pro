import { describe, expect, it, vi } from 'vitest';
import { DeviceType, type DeviceCatalogItem } from '../../../types';
import { createRegistryActions } from './registryActions';
import type { DataClient } from './types';

type Row = { id: string; type: string; model: string; color: string };

const catalog: DeviceCatalogItem[] = [
  { id: 'c1', type: DeviceType.IPHONE, model: 'iPhone Loja', color: 'Verde' },
  { id: 'c2', type: DeviceType.IPHONE, model: 'iPhone Loja', color: 'Azul' },
  { id: 'c3', type: DeviceType.ACCESSORY, model: 'StarLink Mini', color: '' }
];

/** Cliente mínimo: aplica update/delete nas linhas filtradas e devolve o que o banco devolveria. */
const fakeClient = (rows: Row[], outcome: { allowed?: boolean; error?: { code?: string; message?: string } } = {}) => {
  const table = () => {
    let patch: Partial<Row> | null = null;
    let ids: string[] = [];
    const builder = {
      update: (values: Partial<Row>) => { patch = values; return builder; },
      delete: () => { patch = null; return builder; },
      in: (_column: string, values: string[]) => { ids = values; return builder; },
      eq: (_column: string, value: string) => { ids = [value]; return builder; },
      select: async () => {
        if (outcome.error) return { data: null, error: outcome.error };
        if (outcome.allowed === false) return { data: [], error: null };
        const matched = rows.filter((row) => ids.includes(row.id));
        return { data: matched.map((row) => ({ ...row, ...(patch ?? {}) })), error: null };
      }
    };
    return builder;
  };
  return { from: table } as unknown as DataClient;
};

const setup = (outcome?: Parameters<typeof fakeClient>[1]) => {
  let state = [...catalog];
  const setDeviceCatalog = vi.fn((update: DeviceCatalogItem[] | ((prev: DeviceCatalogItem[]) => DeviceCatalogItem[])) => {
    state = typeof update === 'function' ? update(state) : update;
  });
  const actions = createRegistryActions({
    client: fakeClient(catalog.map((entry) => ({ ...entry, color: entry.color || '' })), outcome),
    deviceCatalog: catalog,
    setSellers: vi.fn(),
    setStores: vi.fn(),
    setDeviceCatalog
  });
  return { actions, current: () => state };
};

describe('catálogo de modelos e cores: editar e excluir', () => {
  it('renomeia o modelo em todas as linhas dele, sem tocar nos outros', async () => {
    const { actions, current } = setup();
    await actions.renameDeviceCatalogModel(['c1', 'c2'], '  iPhone da Loja ');
    expect(current().map((entry) => entry.model)).toEqual(['iPhone da Loja', 'iPhone da Loja', 'StarLink Mini']);
  });

  it('não aceita modelo sem nome', async () => {
    const { actions } = setup();
    await expect(actions.renameDeviceCatalogModel(['c1'], '   ')).rejects.toThrow('Informe o nome do modelo.');
  });

  it('troca o nome de uma cor', async () => {
    const { actions, current } = setup();
    await actions.updateDeviceCatalogColor('c1', ' Verde-escuro ');
    expect(current().find((entry) => entry.id === 'c1')?.color).toBe('Verde-escuro');
  });

  it('exclui as linhas pedidas', async () => {
    const { actions, current } = setup();
    await actions.removeDeviceCatalogEntries(['c1', 'c2']);
    expect(current().map((entry) => entry.id)).toEqual(['c3']);
  });

  it('avisa quando o banco não altera nada (sem permissão) em vez de fingir que salvou', async () => {
    const { actions, current } = setup({ allowed: false });
    await expect(actions.removeDeviceCatalogEntries(['c1'])).rejects.toThrow(/não tem permissão no Estoque/);
    expect(current()).toHaveLength(3);
  });

  it('nome repetido vira mensagem clara', async () => {
    const { actions } = setup({ error: { code: '23505', message: 'duplicate key' } });
    await expect(actions.updateDeviceCatalogColor('c1', 'Azul')).rejects.toThrow('Já existe um cadastro com esse nome.');
  });
});
