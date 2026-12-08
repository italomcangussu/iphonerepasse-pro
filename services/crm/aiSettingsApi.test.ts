import { describe, expect, it, vi } from 'vitest';
import { buildAgentConfigPayload, type AgentConfig } from './aiSettingsApi';

vi.mock('../supabase', () => ({ supabase: {} }));

const draft = (overrides: Partial<AgentConfig> = {}): AgentConfig => ({
  id: 'a1',
  store_id: 'outra-loja',
  name: 'Bia',
  model: 'gpt-x',
  system_prompt: 'Oi',
  is_active: true,
  behavior_modes: ['auto_response'],
  auto_send_response: false,
  channel_ids: ['c1'],
  total_invocations: 9,
  total_successes: 9,
  total_failures: 0,
  ...overrides,
});

describe('buildAgentConfigPayload', () => {
  it('usa a loja selecionada e só os campos editáveis', () => {
    expect(buildAgentConfigPayload('store-1', draft())).toEqual({
      store_id: 'store-1',
      name: 'Bia',
      model: 'gpt-x',
      system_prompt: 'Oi',
      is_active: true,
      behavior_modes: ['auto_response'],
      auto_send_response: false,
      channel_ids: ['c1'],
    });
  });

  it('apara textos, cai no modelo padrão e normaliza nulos', () => {
    const payload = buildAgentConfigPayload('store-1', draft({
      name: '  Bia  ',
      model: '   ',
      system_prompt: '   ',
      is_active: null,
      behavior_modes: null,
      auto_send_response: null,
      channel_ids: null,
    }));

    expect(payload).toMatchObject({
      name: 'Bia',
      model: 'gpt-4.1-mini',
      system_prompt: null,
      is_active: false,
      behavior_modes: [],
      auto_send_response: false,
      channel_ids: [],
    });
  });
});
