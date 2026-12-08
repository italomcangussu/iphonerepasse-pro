// Acesso a dados do CRM usado pela aba Campanhas do Marketing (desempenho de broadcasts e rascunhos).
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';
import type { BroadcastDraft } from '../../lib/marketing/broadcastDraft';
import type { BroadcastRow, LeadRow, RecipientRow } from '../../lib/marketing/broadcastStats';

export type CampaignCrmData = {
  broadcasts: BroadcastRow[];
  recipients: RecipientRow[];
  leads: LeadRow[];
};

/**
 * Broadcasts (200 mais recentes), destinatários (até 5000) e leads (2000 mais recentes) da loja.
 * As três leituras rodam uma após a outra (cada `await` resolve antes do `Promise.all`), como na tela de origem.
 */
export const fetchCampaignCrmData = async (storeId: string): Promise<CampaignCrmData> => {
  const [broadcasts, recipients, leads] = await Promise.all([
    assertNoError(
      await supabase
        .from('crm_broadcasts')
        .select('id,name,status,scheduled_for,sent_at,created_at')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })
        .limit(200)
    ),
    assertNoError(
      await supabase
        .from('crm_broadcast_recipients')
        .select('broadcast_id,status')
        .eq('store_id', storeId)
        .limit(5000)
    ),
    assertNoError(
      await supabase
        .from('crm_leads')
        .select('id,source,source_campaign_title,utm_source,utm_campaign,created_at')
        .eq('store_id', storeId)
        .order('created_at', { ascending: false })
        .limit(2000)
    ),
  ]);
  return {
    broadcasts: (broadcasts as BroadcastRow[]) ?? [],
    recipients: (recipients as RecipientRow[]) ?? [],
    leads: (leads as LeadRow[]) ?? [],
  };
};

/** Grava o rascunho; o erro do banco é lançado como veio (não é instância de Error). */
export const insertBroadcastDraft = async (draft: BroadcastDraft): Promise<void> => {
  const { error } = await supabase.from('crm_broadcasts').insert(draft);
  if (error) {
    throw error;
  }
};
