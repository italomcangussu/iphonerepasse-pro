// Acesso a dados da tela de Cashback do CRM Plus. A tela usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export type CashbackRow = {
  lead_id: string;
  lead_name: string | null;
  lifetime_value: number;
  purchase_count: number;
  cashback_available: number;
};

/** Resumo de cashback por lead da loja; resposta que não é lista vira lista vazia. */
export const fetchCashbackSummary = async (storeId: string): Promise<CashbackRow[]> => {
  const data: unknown = assertNoError(await supabase.rpc('get_cashback_summary', { p_store_id: storeId }));
  return Array.isArray(data) ? (data as CashbackRow[]) : [];
};
