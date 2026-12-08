# /crm/channels — pages/CRMChannels.tsx
Layout/guardas: ProtectedLayout · ProtectedRoute · Rota declarada em: App.tsx

## Árvore de componentes
- CRMChannels — pages/CRMChannels.tsx
  - Modal (ui)
  - UazStatusBadge — pages/CRMChannels.tsx

## Hooks
- useCRMStore — components/crm/useCRMStore.ts → —
- useIsMobile — components/ui/Modal.tsx → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —
- useDisclosure — hooks/useDisclosure.ts → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| realtime crm_channels | — | services/crm/channelsApi.ts:127 |
| tabela crm_ai_entry_settings | select, upsert | services/crm/channelsApi.ts:141, services/crm/channelsApi.ts:71 |
| tabela crm_channels | select, update, insert, delete | services/crm/channelsApi.ts:252, services/crm/channelsApi.ts:254, services/crm/channelsApi.ts:259, services/crm/channelsApi.ts:266, services/crm/channelsApi.ts:60, services/crm/channelsApi.ts:94 |
| tabela crm_funnel_stages | select | services/crm/channelsApi.ts:111 |
| tabela crm_funnels | select | services/crm/channelsApi.ts:104 |
