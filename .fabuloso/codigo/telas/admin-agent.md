# /admin-agent — pages/crm/AdminAgentPage.tsx
Layout/guardas: ProtectedRoute · CRMStandaloneLayout · CRMRoleGate · Rota declarada em: pages/crm/CRMStandaloneApp.tsx

## Árvore de componentes
- AdminAgentPage — pages/crm/AdminAgentPage.tsx
  - AdminAgentAuditList — pages/crm/AdminAgentPage.tsx
  - AdminAgentInfoBanner — pages/crm/AdminAgentPage.tsx
  - AdminNumberList — pages/crm/AdminAgentPage.tsx
  - CRMPageFrame — components/crm/CRMPageFrame.tsx

## Hooks
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- usePageHeader — contexts/PageHeaderContext.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| tabela admin_agent_audit_log | select | services/crm/adminAgentApi.ts:54 |
| tabela admin_agent_numbers | select, insert, update, delete | services/crm/adminAgentApi.ts:51, services/crm/adminAgentApi.ts:74, services/crm/adminAgentApi.ts:85, services/crm/adminAgentApi.ts:92 |
| tabela sellers | select | services/crm/adminAgentApi.ts:53 |
| tabela user_profiles | select | services/crm/adminAgentApi.ts:52 |
