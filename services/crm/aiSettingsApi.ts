// Acesso a dados da tela Agentes IA (crm_ai_agent_configs, canais e invocações). A tela usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export type AgentConfig = {
  id: string;
  store_id: string;
  name: string;
  model: string;
  system_prompt: string | null;
  is_active: boolean | null;
  behavior_modes: string[] | null;
  auto_send_response: boolean | null;
  channel_ids: string[] | null;
  total_invocations: number | null;
  total_successes: number | null;
  total_failures: number | null;
};

export type AgentChannel = {
  id: string;
  name: string | null;
  provider: string | null;
  ai_resume_webhook_url: string | null;
};

export type AgentInvocation = {
  id: string;
  agent_config_id: string | null;
  source: string;
  status: string;
  routing_reason: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export const DEFAULT_AGENT_MODEL = 'gpt-4.1-mini';

export type AgentConfigPayload = {
  store_id: string;
  name: string;
  model: string;
  system_prompt: string | null;
  is_active: boolean;
  behavior_modes: string[];
  auto_send_response: boolean;
  channel_ids: string[];
};

/** Monta o que vai para o banco: textos aparados, modelo padrão e listas nunca nulas. */
export const buildAgentConfigPayload = (storeId: string, draft: AgentConfig): AgentConfigPayload => ({
  store_id: storeId,
  name: draft.name.trim(),
  model: draft.model.trim() || DEFAULT_AGENT_MODEL,
  system_prompt: draft.system_prompt?.trim() || null,
  is_active: Boolean(draft.is_active),
  behavior_modes: draft.behavior_modes || [],
  auto_send_response: Boolean(draft.auto_send_response),
  channel_ids: draft.channel_ids || [],
});

export type AiSettingsData = {
  agents: () => AgentConfig[];
  channels: () => AgentChannel[];
  invocations: () => AgentInvocation[];
};

/**
 * Busca agentes, canais ativos e as últimas 40 invocações da loja em paralelo.
 * Cada parte é lida sob demanda e lança o próprio erro (a tela aplica as partes em ordem).
 */
export const fetchAiSettings = async (storeId: string): Promise<AiSettingsData> => {
  const [agentResult, channelResult, invocationResult] = await Promise.all([
    supabase
      .from('crm_ai_agent_configs')
      .select('*')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false }),
    supabase
      .from('crm_channels')
      .select('id,name,provider,ai_resume_webhook_url')
      .eq('store_id', storeId)
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase
      .from('crm_ai_agent_invocations')
      .select('id,agent_config_id,source,status,routing_reason,metadata,created_at')
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(40),
  ]);
  return {
    agents: () => assertNoError(agentResult) as AgentConfig[],
    channels: () => (assertNoError(channelResult) || []) as AgentChannel[],
    invocations: () => (assertNoError(invocationResult) || []) as AgentInvocation[],
  };
};

export const updateAgentConfig = async (id: string, payload: AgentConfigPayload): Promise<void> => {
  assertNoError(await supabase.from('crm_ai_agent_configs').update(payload).eq('id', id));
};

export const createAgentConfig = async (payload: AgentConfigPayload): Promise<AgentConfig> =>
  assertNoError(await supabase.from('crm_ai_agent_configs').insert(payload).select('*').single()) as AgentConfig;

export const deleteAgentConfig = async (id: string): Promise<void> => {
  assertNoError(await supabase.from('crm_ai_agent_configs').delete().eq('id', id));
};
