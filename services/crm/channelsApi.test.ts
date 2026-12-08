import { describe, expect, it, vi } from 'vitest';
import { buildChannelPayload, getChannelWebhookUrl, mapChannel, type ChannelFormValues } from './channelsApi';

vi.mock('../supabase', () => ({ supabase: {}, supabaseUrl: 'https://proj.supabase.co', supabaseAnonKey: 'anon' }));

const form = (overrides: Partial<ChannelFormValues> = {}): ChannelFormValues => ({
  storeId: '',
  name: ' Zap ',
  provider: 'uazapi',
  phoneNumber: ' 88 9999 ',
  isActive: true,
  isAdminConsole: false,
  useForManual: true,
  useForAutomation: false,
  apiEndpoint: ' ',
  apiKey: ' key ',
  uazInstanceToken: ' tok ',
  uazAdminToken: '',
  uazInstanceName: ' loja1 ',
  uazWebhookId: '',
  uazConnectionStatus: 'connected',
  webhookSecret: '',
  aiResumeWebhookUrl: ' https://n8n ',
  aiEntryMode: 'force_ai',
  inboundFunnelId: '',
  inboundFunnelStage: '',
  instagramVerifyToken: ' v ',
  instagramIgUserId: ' ig ',
  instagramUsername: ' user ',
  ...overrides,
});

describe('buildChannelPayload', () => {
  it('UAZAPI: usa a loja de reserva, apara textos, guarda campos UAZ e zera os do Instagram', () => {
    expect(buildChannelPayload(form(), 'store-1', 'iatende')).toEqual({
      store_id: 'store-1',
      name: 'Zap',
      provider: 'uazapi',
      phone_number: '88 9999',
      is_active: true,
      is_admin_console: false,
      use_for_manual: true,
      use_for_automation: false,
      api_endpoint: null,
      api_key: 'key',
      uaz_subdomain: 'iatende',
      webhook_secret: null,
      ai_resume_webhook_url: 'https://n8n',
      ai_entry_mode: 'force_ai',
      uaz_instance_token: 'tok',
      uaz_admin_token: null,
      uaz_instance_name: 'loja1',
      uaz_webhook_id: null,
      uaz_connection_status: 'connected',
      inbound_funnel_id: null,
      inbound_funnel_stage: null,
      instagram_verify_token: null,
      instagram_ig_user_id: null,
      instagram_username: null,
    });
  });

  it('Instagram: subdomínio "api", status desconhecido, sem campos UAZ e loja do formulário', () => {
    const payload = buildChannelPayload(form({ provider: 'instagram_official', storeId: 'store-2' }), 'store-1', 'iatende');
    expect(payload).toMatchObject({
      store_id: 'store-2',
      uaz_subdomain: 'api',
      uaz_connection_status: 'unknown',
      uaz_instance_token: null,
      uaz_instance_name: null,
      instagram_verify_token: 'v',
      instagram_ig_user_id: 'ig',
      instagram_username: 'user',
    });
  });
});

describe('getChannelWebhookUrl', () => {
  it('troca para o domínio de functions e só põe o segredo quando existe', () => {
    expect(getChannelWebhookUrl('ch-1')).toBe('https://proj.functions.supabase.co/crm-uaz-webhook-receiver?channel_id=ch-1');
    expect(getChannelWebhookUrl('ch-1', ' s3 ')).toBe('https://proj.functions.supabase.co/crm-uaz-webhook-receiver?channel_id=ch-1&webhook_secret=s3');
  });
});

describe('mapChannel', () => {
  it('aplica os padrões de campos ausentes', () => {
    expect(mapChannel({ id: 'c', store_id: 's', name: 'n', provider: 'uazapi' })).toMatchObject({
      isActive: false,
      uazSubdomain: 'api',
      uazConnectionStatus: 'unknown',
      aiEntryMode: 'inherit',
      uazWebhookId: null,
      phoneNumber: '',
    });
  });
});
