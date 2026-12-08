# /settings — pages/crm/SettingsPage.tsx
Layout/guardas: ProtectedRoute · CRMStandaloneLayout · CRMRoleGate · Rota declarada em: pages/crm/CRMStandaloneApp.tsx

## Árvore de componentes
- SettingsPage — pages/crm/SettingsPage.tsx
  - CRMChannels — pages/CRMChannels.tsx
    - Modal (ui)
    - UazStatusBadge — pages/CRMChannels.tsx
  - CRMSimpleCrud — components/crm/CRMSimpleCrud.tsx
    - CRMCrudField — components/crm/CRMCrudField.tsx
    - CRMPageFrame — components/crm/CRMPageFrame.tsx
    - DesktopContextMenuHost (ui)
  - Divider — pages/crm/SettingsPage.tsx
  - InfoRow — pages/crm/SettingsPage.tsx
  - LegalLink — pages/crm/SettingsPage.tsx
  - PushOptIn — components/pwa/PushOptIn.tsx
    - PermissionRequest — components/pwa/PermissionRequest.tsx
  - SectionShell — pages/crm/SettingsPage.tsx

## Hooks
- useCRMStore — components/crm/useCRMStore.ts → —
- useIsMobile — components/ui/Modal.tsx → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- useAuth — contexts/AuthContext.tsx → —
- usePageHeader — contexts/PageHeaderContext.tsx → —
- useTheme — contexts/ThemeContext.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —
- useConsents — hooks/useConsents.ts → user_consents(s,u,U)
- useDesktopContextMenu — hooks/useDesktopContextMenu.tsx → —
- useDialogA11y — hooks/useDialogA11y.ts → —
- useDisclosure — hooks/useDisclosure.ts → —
- usePushNotifications — hooks/usePushNotifications.ts → edge push-subscribe
- useData — services/dataContext.tsx → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| edge push-subscribe | — | services/pushClient.ts:208, services/pushClient.ts:229 |
| edge user-account-delete | — | pages/crm/SettingsPage.tsx:322, pages/crm/SettingsPage.tsx:353 |
| edge user-data-export | — | pages/crm/SettingsPage.tsx:275 |
| realtime crm_channels | — | services/crm/channelsApi.ts:127 |
| tabela crm_ai_entry_settings | select, upsert | services/crm/channelsApi.ts:141, services/crm/channelsApi.ts:71 |
| tabela crm_channels | select, update, insert, delete | services/crm/channelsApi.ts:252, services/crm/channelsApi.ts:254, services/crm/channelsApi.ts:259, services/crm/channelsApi.ts:266, services/crm/channelsApi.ts:60, services/crm/channelsApi.ts:94 |
| tabela crm_funnel_stages | select | services/crm/channelsApi.ts:111 |
| tabela crm_funnels | select | services/crm/channelsApi.ts:104 |
| tabela user_consents | select, upsert, update | hooks/useConsents.ts:110, hooks/useConsents.ts:30, hooks/useConsents.ts:80 |
