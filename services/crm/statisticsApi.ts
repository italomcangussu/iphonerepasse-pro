// Acesso a dados da tela de Estatísticas do CRM Plus. A tela usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export type CrmStatistics = {
  total_leads: number;
  total_customers: number;
  open_conversations: number;
  sent_messages_24h: number;
  inbound_messages_24h: number;
  conversion_rate: number;
  pipeline_value: number;
};

export const fetchCrmStatistics = async (storeId: string): Promise<Partial<CrmStatistics> | null> =>
  assertNoError(await supabase.rpc('get_crm_statistics', { p_store_id: storeId }));
