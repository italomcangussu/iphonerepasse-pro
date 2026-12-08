// Acesso a dados da tela de Canais do CRM (crm_channels, padrão de entrada da loja, funis,
// realtime e a edge function crm-uaz-instance-admin). A tela usa só este módulo.
import { supabase, supabaseAnonKey, supabaseUrl } from '../supabase';
import { assertNoError } from '../../utils/supabase';
import type { CRMAIEntryMode, CRMChannel, CRMProvider } from '../../types';

export type UazAction = 'create_instance' | 'connect_instance' | 'status_instance' | 'sync_webhook' | 'disconnect_instance';
export type StoreEntryFallbackMode = 'force_ai' | 'force_human';

export type FunnelOption = {
  id: string;
  name: string;
  store_id: string;
};

/** Linha crua de crm_channels (snake_case) → canal do domínio. */
export const mapChannel = (raw: Record<string, any>): CRMChannel => ({
  id: raw.id,
  storeId: raw.store_id,
  name: raw.name,
  provider: raw.provider,
  isActive: Boolean(raw.is_active),
  isAdminConsole: Boolean(raw.is_admin_console),
  useForManual: Boolean(raw.use_for_manual),
  useForAutomation: Boolean(raw.use_for_automation),
  phoneNumber: raw.phone_number || '',
  apiEndpoint: raw.api_endpoint || '',
  apiKey: raw.api_key || '',
  uazSubdomain: raw.uaz_subdomain || 'api',
  uazInstanceToken: raw.uaz_instance_token || '',
  uazAdminToken: raw.uaz_admin_token || '',
  uazInstanceName: raw.uaz_instance_name || '',
  uazWebhookId: raw.uaz_webhook_id || null,
  uazConnectionStatus: raw.uaz_connection_status || 'unknown',
  uazLastStatus: raw.uaz_last_status || null,
  uazLastStatusAt: raw.uaz_last_status_at || null,
  webhookSecret: raw.webhook_secret || '',
  aiResumeWebhookUrl: raw.ai_resume_webhook_url || '',
  aiEntryMode: raw.ai_entry_mode || 'inherit',
  inboundFunnelId: raw.inbound_funnel_id || null,
  inboundFunnelStage: raw.inbound_funnel_stage || null,
  instagramVerifyToken: raw.instagram_verify_token || null,
  instagramIgUserId: raw.instagram_ig_user_id || null,
  instagramUsername: raw.instagram_username || null,
  createdAt: raw.created_at,
  updatedAt: raw.updated_at,
});

/** URL que a UAZAPI chama ao receber mensagens deste canal (domínio de functions do projeto). */
export const getChannelWebhookUrl = (channelId: string, webhookSecret?: string | null): string => {
  const base = (supabaseUrl || 'https://example.supabase.co').replace('.supabase.co', '.functions.supabase.co');
  const url = new URL('/crm-uaz-webhook-receiver', base.endsWith('/') ? base : `${base}/`);
  url.searchParams.set('channel_id', channelId);
  if (webhookSecret?.trim()) url.searchParams.set('webhook_secret', webhookSecret.trim());
  return url.toString();
};

// --- Leituras ----------------------------------------------------------------

const listChannelsQuery = () => supabase
  .from('crm_channels')
  .select('*')
  .order('created_at', { ascending: false });

export const fetchChannelsWithStoreFallback = async (
  storeId: string | null | undefined,
): Promise<{ channels: CRMChannel[]; fallbackMode: StoreEntryFallbackMode }> => {
  const [channelsResult, settingsResult] = await Promise.all([
    listChannelsQuery(),
    storeId
      ? supabase
        .from('crm_ai_entry_settings')
        .select('fallback_mode')
        .eq('store_id', storeId)
        .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  const data = assertNoError(channelsResult);
  const settings = assertNoError(settingsResult) as { fallback_mode?: string } | null;
  return {
    fallbackMode: settings?.fallback_mode === 'force_ai' ? 'force_ai' : 'force_human',
    channels: (data || []).map(mapChannel),
  };
};

/** Relê a lista sem lançar: devolve `null` quando a leitura falha (atualização silenciosa). */
export const fetchChannelsQuietly = async (): Promise<CRMChannel[] | null> => {
  const { data, error } = await listChannelsQuery();
  if (!error && Array.isArray(data)) return data.map(mapChannel);
  return null;
};

export const fetchChannelById = async (channelId: string): Promise<CRMChannel | null> => {
  const data = assertNoError(await supabase
    .from('crm_channels')
    .select('*')
    .eq('id', channelId)
    .maybeSingle());
  return data ? mapChannel(data) : null;
};

export const fetchSalesFunnelsAndStages = async (): Promise<{ funnels: FunnelOption[]; stageIds: string[] }> => {
  const [funnelsData, stageData] = await Promise.all([
    supabase
      .from('crm_funnels')
      .select('id, name, store_id')
      .eq('funnel_type', 'sales')
      .eq('is_active', true)
      .order('created_at', { ascending: true })
      .then(assertNoError),
    supabase
      .from('crm_funnel_stages')
      .select('id')
      .eq('funnel_type', 'sales')
      .eq('is_active', true)
      .order('order', { ascending: true })
      .then(assertNoError),
  ]);
  return {
    funnels: (funnelsData || []) as FunnelOption[],
    stageIds: (stageData || []).map((entry: { id: unknown }) => String(entry.id)),
  };
};

/** Avisa a cada UPDATE em crm_channels (ex.: webhook `connection` da UAZAPI). Devolve o cancelamento. */
export const subscribeToChannelUpdates = (onUpdate: () => void): (() => void) => {
  const sub = supabase
    .channel('crm-channels-live-status')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'crm_channels' },
      () => { onUpdate(); },
    )
    .subscribe();
  return () => { void supabase.removeChannel(sub); };
};

// --- Gravações ---------------------------------------------------------------

export const saveStoreEntryFallback = async (storeId: string, mode: StoreEntryFallbackMode): Promise<void> => {
  assertNoError(await supabase
    .from('crm_ai_entry_settings')
    .upsert({
      store_id: storeId,
      is_enabled: true,
      fallback_mode: mode,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'store_id' }));
};

export type ChannelFormValues = {
  storeId: string;
  name: string;
  provider: CRMProvider;
  phoneNumber: string;
  isActive: boolean;
  isAdminConsole: boolean;
  useForManual: boolean;
  useForAutomation: boolean;
  apiEndpoint: string;
  apiKey: string;
  uazInstanceToken: string;
  uazAdminToken: string;
  uazInstanceName: string;
  uazWebhookId: string;
  uazConnectionStatus: NonNullable<CRMChannel['uazConnectionStatus']>;
  webhookSecret: string;
  aiResumeWebhookUrl: string;
  aiEntryMode: CRMAIEntryMode;
  inboundFunnelId: string;
  inboundFunnelStage: string;
  instagramVerifyToken: string;
  instagramIgUserId: string;
  instagramUsername: string;
};

const trimOrNull = (value: string): string | null => value.trim() || null;

/** Campos UAZAPI: só valem para canais `uazapi`; nos outros vão nulos. */
const uazFields = (form: ChannelFormValues, uazSubdomain: string) => {
  if (form.provider !== 'uazapi') {
    return {
      uaz_subdomain: 'api',
      uaz_instance_token: null,
      uaz_admin_token: null,
      uaz_instance_name: null,
      uaz_webhook_id: null,
      uaz_connection_status: 'unknown' as const,
    };
  }
  return {
    uaz_subdomain: uazSubdomain,
    uaz_instance_token: trimOrNull(form.uazInstanceToken),
    uaz_admin_token: trimOrNull(form.uazAdminToken),
    uaz_instance_name: trimOrNull(form.uazInstanceName),
    uaz_webhook_id: trimOrNull(form.uazWebhookId),
    uaz_connection_status: form.uazConnectionStatus,
  };
};

/** Campos do Instagram: só valem para `instagram_official`. */
const instagramFields = (form: ChannelFormValues) => {
  const isInstagram = form.provider === 'instagram_official';
  return {
    instagram_verify_token: isInstagram ? trimOrNull(form.instagramVerifyToken) : null,
    instagram_ig_user_id: isInstagram ? trimOrNull(form.instagramIgUserId) : null,
    instagram_username: isInstagram ? trimOrNull(form.instagramUsername) : null,
  };
};

/**
 * Linha gravada em crm_channels: textos aparados e vazio → null; campos UAZAPI só para
 * `uazapi` e campos do Instagram só para `instagram_official`.
 */
export const buildChannelPayload = (
  form: ChannelFormValues,
  fallbackStoreId: string | null | undefined,
  uazSubdomain: string,
) => {
  const uaz = uazFields(form, uazSubdomain);
  return {
    store_id: form.storeId || fallbackStoreId,
    name: form.name.trim(),
    provider: form.provider,
    phone_number: form.phoneNumber.trim(),
    is_active: form.isActive,
    is_admin_console: form.isAdminConsole,
    use_for_manual: form.useForManual,
    use_for_automation: form.useForAutomation,
    api_endpoint: trimOrNull(form.apiEndpoint),
    api_key: trimOrNull(form.apiKey),
    uaz_subdomain: uaz.uaz_subdomain,
    webhook_secret: trimOrNull(form.webhookSecret),
    ai_resume_webhook_url: trimOrNull(form.aiResumeWebhookUrl),
    ai_entry_mode: form.aiEntryMode,
    uaz_instance_token: uaz.uaz_instance_token,
    uaz_admin_token: uaz.uaz_admin_token,
    uaz_instance_name: uaz.uaz_instance_name,
    uaz_webhook_id: uaz.uaz_webhook_id,
    uaz_connection_status: uaz.uaz_connection_status,
    inbound_funnel_id: form.inboundFunnelId || null,
    inbound_funnel_stage: form.inboundFunnelStage || null,
    ...instagramFields(form),
  };
};

export type ChannelPayload = ReturnType<typeof buildChannelPayload>;

/** Com `id`, atualiza o canal; sem, cria. */
export const saveChannelRow = async (id: string | null, payload: ChannelPayload): Promise<void> => {
  if (id) {
    assertNoError(await supabase.from('crm_channels').update(payload).eq('id', id));
  } else {
    assertNoError(await supabase.from('crm_channels').insert(payload));
  }
};

export const setChannelActive = async (channelId: string, isActive: boolean): Promise<void> => {
  assertNoError(await supabase
    .from('crm_channels')
    .update({ is_active: isActive })
    .eq('id', channelId));
};

export const deleteChannel = async (channelId: string): Promise<void> => {
  assertNoError(await supabase.from('crm_channels').delete().eq('id', channelId));
};

// --- Edge function crm-uaz-instance-admin ------------------------------------

const resolveAccessToken = async (forceRefresh = false): Promise<string> => {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(sessionError.message || 'Não foi possível validar sua sessão.');
  }

  const session = sessionData.session;
  const nowInSeconds = Math.floor(Date.now() / 1000);
  const expiresAt = session?.expires_at ?? 0;
  let accessToken = session?.access_token;

  if (forceRefresh || !accessToken || expiresAt <= nowInSeconds + 30) {
    const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError) {
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    accessToken = refreshed.session?.access_token;
  }

  if (!accessToken) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  return accessToken;
};

/** Chama uma edge function com token renovado; repete uma vez se a resposta for 401. */
const invokeAuthorizedFunction = async (
  functionName: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown> | null> => {
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Configuração do Supabase ausente no frontend.');
  }

  const invokeWithToken = async (token: string) =>
    fetch(`${supabaseUrl}/functions/v1/${functionName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

  let accessToken = await resolveAccessToken(true);
  let response = await invokeWithToken(accessToken);
  let data = (await response.json().catch(() => null)) as Record<string, unknown> | null;

  if (response.status === 401) {
    accessToken = await resolveAccessToken(true);
    response = await invokeWithToken(accessToken);
    data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  }

  if (!response.ok) {
    const resolvedError = String(data?.error || data?.message || '').trim();
    if (response.status === 401) {
      throw new Error(resolvedError || 'Sessão expirada ou inválida. Faça login novamente.');
    }
    throw new Error(resolvedError || `Falha ao executar ${functionName} (${response.status}).`);
  }

  return data;
};

export const invokeUazInstanceAdmin = (action: UazAction, channelId: string, instanceName: string) =>
  invokeAuthorizedFunction('crm-uaz-instance-admin', {
    action,
    channelId,
    payload: { instance_name: instanceName || undefined },
  });
