import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { formatDateTimeBRL } from '../../utils/inputMasks';
import { Bot, RefreshCw, Save, Trash2 } from 'lucide-react';
import CRMPageFrame from '../../components/crm/CRMPageFrame';
import {
  DEFAULT_AGENT_MODEL,
  buildAgentConfigPayload,
  createAgentConfig,
  deleteAgentConfig,
  fetchAiSettings,
  updateAgentConfig,
  type AgentChannel as Channel,
  type AgentConfig,
  type AgentInvocation as Invocation,
} from '../../services/crm/aiSettingsApi';
import { useToast } from '../../components/ui/ToastProvider';
import { useCRMStore } from '../../components/crm/useCRMStore';

const EMPTY_AGENT: AgentConfig = {
  id: '',
  store_id: '',
  name: 'Agente CRM',
  model: DEFAULT_AGENT_MODEL,
  system_prompt: '',
  is_active: false,
  behavior_modes: ['auto_response', 'lead_qualification', 'sentiment_analysis'],
  auto_send_response: true,
  channel_ids: [],
  total_invocations: 0,
  total_successes: 0,
  total_failures: 0,
};

const BEHAVIOR_MODES = [
  { value: 'auto_response', label: 'Resposta automática' },
  { value: 'lead_qualification', label: 'Qualificação' },
  { value: 'sentiment_analysis', label: 'Escala por sentimento' },
  { value: 'suggest_response', label: 'Sugestão para humano' },
];

const INVOCATION_STATUS: Record<string, string> = {
  success: 'Sucesso',
  error: 'Falha',
  dispatched: 'Despachado',
  pending: 'Pendente',
  skipped: 'Ignorado',
};

function IOSSwitch({
  id,
  checked,
  onChange,
  label,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 min-h-[44px]">
      <span id={id} className="text-sm font-semibold text-slate-700 dark:text-slate-200 select-none">
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        onClick={() => onChange(!checked)}
        style={{ WebkitTapHighlightColor: 'transparent' }}
        className={`relative inline-flex h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 ${
          checked ? 'bg-brand-500' : 'bg-slate-300 dark:bg-slate-600'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-ios26-sm transition-transform duration-200 ${
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

const BehaviorModePicker: React.FC<{ modes: string[] | null; onToggle: (mode: string) => void }> = ({ modes, onToggle }) => (
  <>
    <p className="crm-field-label mt-4">O que o agente faz</p>
    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="O que o agente faz">
      {BEHAVIOR_MODES.map((mode) => (
        <button
          key={mode.value}
          type="button"
          aria-pressed={Boolean(modes?.includes(mode.value))}
          className={`min-h-[44px] px-4 rounded-full text-xs font-semibold transition-colors ${modes?.includes(mode.value) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`}
          onClick={() => onToggle(mode.value)}
        >
          {mode.label}
        </button>
      ))}
    </div>
  </>
);

type ChannelPickerProps = {
  channels: Channel[];
  selectedIds: string[] | null;
  onToggle: (channelId: string) => void;
};

const ChannelPicker: React.FC<ChannelPickerProps> = ({ channels, selectedIds, onToggle }) => (
  <div className="mt-4">
    <p className="crm-field-label">Canais vinculados</p>
    <div className="grid gap-2 md:grid-cols-2">
      {channels.map((channel) => (
        <label key={channel.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
          <span>
            <span className="block font-semibold text-slate-900 dark:text-slate-100">{channel.name || channel.provider}</span>
            <span className={channel.ai_resume_webhook_url?.startsWith('https://') ? 'text-xs text-emerald-600 dark:text-emerald-400' : 'text-xs text-red-600 dark:text-red-400'}>
              {channel.ai_resume_webhook_url?.startsWith('https://') ? 'Webhook IA configurado' : 'Sem webhook IA'}
            </span>
          </span>
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            checked={Boolean(selectedIds?.includes(channel.id))}
            onChange={() => onToggle(channel.id)}
          />
        </label>
      ))}
    </div>
  </div>
);

type AgentListProps = {
  loading: boolean;
  agents: AgentConfig[];
  selectedId: string;
  onSelect: (agent: AgentConfig) => void;
};

const AgentList: React.FC<AgentListProps> = ({ loading, agents, selectedId, onSelect }) => {
  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        ))}
      </div>
    );
  }
  if (agents.length === 0) {
    return <p className="p-3 text-sm text-slate-500 dark:text-slate-400">Nenhum agente configurado.</p>;
  }
  return (
    <div className="space-y-2">
      {agents.map((agent) => (
        <button
          key={agent.id}
          type="button"
          className={`w-full rounded-xl border p-3 text-left text-sm transition-colors ${agent.id === selectedId ? 'border-brand-300 bg-brand-50 text-brand-900 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-100' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'}`}
          onClick={() => onSelect(agent)}
        >
          <span className="block font-semibold">{agent.name}</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">{agent.is_active ? 'Ativo' : 'Inativo'} · {agent.total_invocations || 0} chamadas</span>
        </button>
      ))}
    </div>
  );
};

const InvocationList: React.FC<{ invocations: Invocation[] }> = ({ invocations }) => (
  <div className="crm-card p-4">
    <h3 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">Invocações recentes</h3>
    <div className="space-y-2">
      {invocations.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Nenhum log recente.</p>
      ) : invocations.map((item) => (
        <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{item.source} · {item.routing_reason || 'sem roteamento'}</span>
            <span className={item.status === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
              {INVOCATION_STATUS[item.status] ?? item.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{formatDateTimeBRL(item.created_at)}</p>
        </div>
      ))}
    </div>
  </div>
);

const AISettingsPage: React.FC = () => {
  const { selectedStoreId } = useCRMStore();
  const toast = useToast();
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [invocations, setInvocations] = useState<Invocation[]>([]);
  const [draft, setDraft] = useState<AgentConfig>(EMPTY_AGENT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const selectedAgentInvocations = useMemo(
    () => invocations.filter((item) => !draft.id || item.agent_config_id === draft.id),
    [draft.id, invocations],
  );

  const loadData = useCallback(async () => {
    if (!selectedStoreId) return;
    setLoading(true);
    try {
      const data = await fetchAiSettings(selectedStoreId);
      const agentRows = data.agents();
      setAgents(agentRows);
      setChannels(data.channels());
      setInvocations(data.invocations());
      setDraft(agentRows[0] || { ...EMPTY_AGENT, store_id: selectedStoreId });
    } catch (error) {
      toast.error((error as Error)?.message || 'Falha ao carregar agentes IA.');
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleBehaviorMode = (mode: string) => {
    setDraft((prev) => {
      const modes = new Set(prev.behavior_modes || []);
      if (modes.has(mode)) modes.delete(mode);
      else modes.add(mode);
      return { ...prev, behavior_modes: Array.from(modes) };
    });
  };

  const toggleChannel = (channelId: string) => {
    setDraft((prev) => {
      const ids = new Set(prev.channel_ids || []);
      if (ids.has(channelId)) ids.delete(channelId);
      else ids.add(channelId);
      return { ...prev, channel_ids: Array.from(ids) };
    });
  };

  const saveAgent = async () => {
    if (!selectedStoreId) return;
    if (!draft.name.trim()) return toast.warning('Informe o nome do agente.');

    setSaving(true);
    try {
      const payload = buildAgentConfigPayload(selectedStoreId, draft);

      if (draft.id) {
        await updateAgentConfig(draft.id, payload);
      } else {
        setDraft(await createAgentConfig(payload));
      }
      toast.success('Agente IA salvo.');
      await loadData();
    } catch (error) {
      toast.error((error as Error)?.message || 'Falha ao salvar agente IA.');
    } finally {
      setSaving(false);
    }
  };

  const deleteAgent = async () => {
    if (!draft.id) return;
    const confirmed = await toast.confirm({
      title: 'Excluir agente IA',
      description: `O agente "${draft.name}" será excluído permanentemente.`,
      confirmLabel: 'Excluir',
      variant: 'danger',
    });
    if (!confirmed) return;
    await deleteAgentConfig(draft.id);
    toast.success('Agente IA excluído.');
    await loadData();
  };

  return (
    <CRMPageFrame
      title="Agentes IA"
      description="Configuração, teste e logs dos agentes externos conectados via n8n/webhook."
    >
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="crm-card p-3">
          <button
            type="button"
            className="crm-btn crm-btn-primary mb-3 w-full justify-center"
            onClick={() => setDraft({ ...EMPTY_AGENT, store_id: selectedStoreId })}
          >
            <Bot size={16} /> Novo agente
          </button>
          <AgentList loading={loading} agents={agents} selectedId={draft.id} onSelect={setDraft} />
        </aside>

        <section className="space-y-4">
          <div className="crm-card p-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block">
                <span className="crm-field-label">Nome</span>
                <input className="crm-input" value={draft.name} onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))} />
              </label>
              <label className="block">
                <span className="crm-field-label">Modelo de IA</span>
                <input className="crm-input" value={draft.model} onChange={(event) => setDraft((prev) => ({ ...prev, model: event.target.value }))} />
              </label>
            </div>
            <label className="mt-4 block">
              <span className="crm-field-label">Instruções do agente</span>
              <span className="mb-1 block text-xs text-slate-600 dark:text-slate-400">Como o agente deve falar e o que ele pode ou não fazer.</span>
              <textarea className="crm-input min-h-28" value={draft.system_prompt || ''} onChange={(event) => setDraft((prev) => ({ ...prev, system_prompt: event.target.value }))} />
            </label>

            <BehaviorModePicker modes={draft.behavior_modes} onToggle={toggleBehaviorMode} />

            <div className="mt-4 grid gap-1 md:grid-cols-2">
              <IOSSwitch
                id="is-active"
                checked={Boolean(draft.is_active)}
                onChange={(v) => setDraft((prev) => ({ ...prev, is_active: v }))}
                label="Agente ativo"
              />
              <IOSSwitch
                id="auto-send"
                checked={Boolean(draft.auto_send_response)}
                onChange={(v) => setDraft((prev) => ({ ...prev, auto_send_response: v }))}
                label="Auto enviar resposta"
              />
            </div>

            <ChannelPicker channels={channels} selectedIds={draft.channel_ids} onToggle={toggleChannel} />

            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className="crm-btn crm-btn-primary" disabled={saving} onClick={() => void saveAgent()}>
                <Save size={16} /> {saving ? 'Salvando...' : 'Salvar'}
              </button>
              {draft.id && (
                <button type="button" className="crm-btn crm-btn-secondary text-red-600 dark:text-red-400 border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/30" onClick={() => void deleteAgent()}>
                  <Trash2 size={16} /> Excluir
                </button>
              )}
              <button type="button" className="crm-btn crm-btn-secondary" onClick={() => void loadData()}>
                <RefreshCw size={16} /> Atualizar
              </button>
            </div>
          </div>

          <InvocationList invocations={selectedAgentInvocations} />
        </section>
      </div>
    </CRMPageFrame>
  );
};

export default AISettingsPage;
