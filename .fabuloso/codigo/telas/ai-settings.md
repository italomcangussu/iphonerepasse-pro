# /ai-settings — pages/crm/AISettingsPage.tsx
Layout/guardas: ProtectedRoute · CRMStandaloneLayout · CRMRoleGate · Rota declarada em: pages/crm/CRMStandaloneApp.tsx

## Árvore de componentes
- AISettingsPage — pages/crm/AISettingsPage.tsx
  - AgentList — pages/crm/AISettingsPage.tsx
  - BehaviorModePicker — pages/crm/AISettingsPage.tsx
  - CRMPageFrame — components/crm/CRMPageFrame.tsx
  - ChannelPicker — pages/crm/AISettingsPage.tsx
  - IOSSwitch — pages/crm/AISettingsPage.tsx
  - InvocationList — pages/crm/AISettingsPage.tsx

## Hooks
- useCRMStore — components/crm/useCRMStore.ts → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- usePageHeader — contexts/PageHeaderContext.tsx → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| tabela crm_ai_agent_configs | select, update, insert, delete | services/crm/aiSettingsApi.ts:100, services/crm/aiSettingsApi.ts:104, services/crm/aiSettingsApi.ts:107, services/crm/aiSettingsApi.ts:74 |
| tabela crm_ai_agent_invocations | select | services/crm/aiSettingsApi.ts:85 |
| tabela crm_channels | select | services/crm/aiSettingsApi.ts:79 |
