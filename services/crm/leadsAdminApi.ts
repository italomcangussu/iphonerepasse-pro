// Acesso a dados da tela de Leads do CRM (lista, detalhe, marcar cliente, mover etapa). A tela usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export type LeadCustomerFilter = 'all' | 'customer' | 'lead';

export type LeadSearchCriteria = {
  search: string;
  funnelStage: string;
  customerFilter: LeadCustomerFilter;
};

/** Filtros do `search_leads`: só o que foi preenchido, textos aparados. */
export const buildLeadSearchFilters = ({ search, funnelStage, customerFilter }: LeadSearchCriteria): Record<string, unknown> => {
  const filters: Record<string, unknown> = {};
  if (search.trim()) filters.search = search.trim();
  if (funnelStage.trim()) filters.funnel_stage = funnelStage.trim();
  if (customerFilter === 'customer') filters.is_customer = true;
  if (customerFilter === 'lead') filters.is_customer = false;
  return filters;
};

/** `search_leads` responde ora `{ items: [...] }`, ora a lista direto; qualquer outra coisa vira lista vazia. */
export const extractLeadItems = (data: unknown): unknown[] => {
  const items = (data as { items?: unknown } | null)?.items;
  if (Array.isArray(items)) return items;
  return Array.isArray(data) ? data : [];
};

/** IDs das etapas ativas do funil de vendas, na ordem do funil. */
export const fetchSalesStageIds = async (): Promise<string[]> => {
  const data = assertNoError(await supabase
    .from('crm_funnel_stages')
    .select('id')
    .eq('funnel_type', 'sales')
    .eq('is_active', true)
    .order('order', { ascending: true }));
  return (data || []).map((item: { id: unknown }) => String(item.id));
};

export const searchStoreLeads = async (storeId: string, criteria: LeadSearchCriteria): Promise<unknown[]> => {
  const data: unknown = assertNoError(await supabase.rpc('search_leads', {
    p_store_id: storeId,
    p_filters: buildLeadSearchFilters(criteria),
    p_limit: 100,
    p_offset: 0,
  }));
  return extractLeadItems(data);
};

export const fetchLeadFullData = async (leadId: string): Promise<unknown> => {
  const data: unknown = assertNoError(await supabase.rpc('get_lead_full_data', { p_lead_id: leadId }));
  return data || null;
};

export type MarkLeadAsCustomerResult = { success?: boolean; error?: string } | null;

export const markLeadAsCustomer = async (leadId: string): Promise<MarkLeadAsCustomerResult> =>
  assertNoError(await supabase.rpc('mark_lead_as_customer', {
    p_lead_id: leadId,
    p_customer_id: null,
  }));

export const moveLeadToStage = async (leadId: string, toStage: string): Promise<void> => {
  assertNoError(await supabase.rpc('move_crm_lead_stage', {
    p_lead_id: leadId,
    p_to_stage: toStage,
    p_to_funnel_id: null,
    p_changed_by: null,
    p_notes: 'crm_leads_ui',
  }));
};
