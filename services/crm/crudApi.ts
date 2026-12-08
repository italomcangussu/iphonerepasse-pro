// Acesso a dados do cadastro genérico do CRM (CRMSimpleCrud). O componente usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export type CrudRow = Record<string, unknown>;

export type CrudLookupSource = {
  table: string;
  valueKey: string;
  labelKey: string;
  storeScoped?: boolean;
};

export type CrudLookupOption = { value: string; label: string };

/** Opções de um seletor buscado no banco. Erro de leitura vira lista vazia (o seletor só fica sem opções). */
export const fetchLookupOptions = async (lookup: CrudLookupSource, storeId: string | null | undefined): Promise<CrudLookupOption[]> => {
  let query = supabase.from(lookup.table).select(`${lookup.valueKey}, ${lookup.labelKey}`);
  if (lookup.storeScoped && storeId) query = query.eq('store_id', storeId);
  const { data } = await query;
  // A seleção é montada em tempo de execução: o tipo inferido do supabase-js não se aplica.
  const rows = (data || []) as unknown as CrudRow[];
  return rows.map((row) => ({
    value: String(row[lookup.valueKey]),
    label: String(row[lookup.labelKey] || row[lookup.valueKey]),
  }));
};

export type CrudListQuery = {
  table: string;
  /** Filtra por loja quando presente (`requireStore`). */
  store?: { column: string; id: string | null | undefined };
  orderBy?: { column: string; ascending?: boolean };
};

/** Lista os registros; sem `orderBy` ordena por `created_at` decrescente. */
export const fetchCrudRows = async ({ table, store, orderBy }: CrudListQuery): Promise<CrudRow[]> => {
  let query = supabase.from(table).select('*');
  if (store) {
    query = query.eq(store.column, store.id);
  }
  if (orderBy) {
    query = query.order(orderBy.column, { ascending: orderBy.ascending ?? false });
  } else {
    query = query.order('created_at', { ascending: false });
  }
  const data = assertNoError(await query);
  return (data || []) as CrudRow[];
};

export const insertCrudRow = async (table: string, payload: CrudRow): Promise<void> => {
  assertNoError(await supabase.from(table).insert(payload));
};

export const updateCrudRow = async (table: string, id: string, payload: CrudRow): Promise<void> => {
  assertNoError(await supabase.from(table).update(payload).eq('id', id));
};

export const deleteCrudRow = async (table: string, id: string): Promise<void> => {
  assertNoError(await supabase.from(table).delete().eq('id', id));
};
