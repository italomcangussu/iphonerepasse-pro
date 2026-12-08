import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

// Only the one-off historical backfills stay here as text checks: they ran
// once over production data and have no function or trigger to exercise.
// Everything with ongoing behavior is locked by real tests:
// - crm-leads-api handler → handler.characterization.test.ts (Deno)
// - search_leads, get_lead_full_data, update_lead_memory, agent triggers
//   → supabase/tests/pglite/crm_leads_api_reads.sql
// - sale→lead traceability, BR phone matching, Ads dashboard, grants
//   → supabase/tests/pglite/crm_ads_traceability.sql
const salesCrmLeadBackfillCrossStoreSource = readFileSync('supabase/migrations/20260709154855_backfill_sales_crm_lead_id_cross_store.sql', 'utf8');
const adsOriginPayloadBackfillSource = readFileSync('supabase/migrations/20260709160207_backfill_ads_origin_from_message_payloads.sql', 'utf8');

describe('crm one-off backfill migrations', () => {
  it('backfills sales CRM lead IDs only for deterministic customer or phone matches', () => {
    expect(salesCrmLeadBackfillCrossStoreSource).toContain('where s.crm_lead_id is null');
    expect(salesCrmLeadBackfillCrossStoreSource).toContain('and tied_at_rank = 1');
    expect(salesCrmLeadBackfillCrossStoreSource).toContain('update public.sales s');
  });

  it('backfills Ads lead origin from historical message payloads', () => {
    expect(adsOriginPayloadBackfillSource).toContain("'{message,content,contextInfo,externalAdReply}'");
    expect(adsOriginPayloadBackfillSource).toContain('source_ad_context = coalesce');
    expect(adsOriginPayloadBackfillSource).toContain("'is_from_ad', true");
    expect(adsOriginPayloadBackfillSource).toContain("'campaign_id'");
    expect(adsOriginPayloadBackfillSource).toContain("'campaign_title'");
    expect(adsOriginPayloadBackfillSource).toContain("'source_url'");
    expect(adsOriginPayloadBackfillSource).toContain('perform public.crm_upsert_ad_attribution(r.lead_id)');
    expect(adsOriginPayloadBackfillSource).toContain('or l.source_ad_context is null');
  });
});
