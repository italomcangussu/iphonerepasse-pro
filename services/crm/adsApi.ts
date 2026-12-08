// Acesso a dados do painel de Ads do CRM Plus. A tela usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export type AdsGroup = {
  group_key: string;
  auto_name: string | null;
  status: string;
  source_app: string;
  sample_title: string | null;
  sample_body: string | null;
  sample_media_url: string | null;
  sample_thumbnail_url: string | null;
  sample_source_url: string | null;
  creative_image_url?: string | null;
  creative_source_url?: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  last_attribution_at: string | null;
  attributions: number;
  leads: number;
  customers: number;
  real_customers?: number;
  revenue: number;
  direct_revenue?: number;
  fallback_revenue?: number;
  conversion_rate: number;
  assisted_conversion_rate?: number;
  real_conversion_rate?: number;
  score: number;
  grade: string;
  is_active: boolean;
  conversions?: AdsConversion[];
};

export type AdsConversion = {
  lead_id: string;
  lead_name: string | null;
  lead_phone: string | null;
  lead_stage: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  sale_id: string;
  sale_store_id?: string | null;
  sale_number: number | null;
  sale_total: number;
  sale_date: string | null;
  items_count: number;
  product_models: string[] | null;
  conversion_source: string;
};

export type AdsSummary = {
  active_campaigns: number;
  total_campaigns: number;
  total_leads: number;
  total_customers: number;
  real_customers?: number;
  total_revenue: number;
  direct_revenue?: number;
  fallback_revenue?: number;
  conversion_rate: number;
  assisted_conversion_rate?: number;
  real_conversion_rate?: number;
};

export type AdsDashboard = {
  groups: AdsGroup[];
  summary: Partial<AdsSummary>;
};

type AdsDashboardPayload = { groups?: unknown; summary?: Partial<AdsSummary> | null } | null;

/** Painel de campanhas da loja; grupos que não vêm como lista viram lista vazia. */
export const fetchAdsDashboard = async (storeId: string): Promise<AdsDashboard> => {
  const data: AdsDashboardPayload = assertNoError(await supabase.rpc('get_crm_ads_dashboard', { p_store_id: storeId }));
  return {
    groups: Array.isArray(data?.groups) ? (data.groups as AdsGroup[]) : [],
    summary: data?.summary || {},
  };
};
