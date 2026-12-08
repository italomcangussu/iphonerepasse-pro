# /leads/:leadId — pages/crm/LeadsPage.tsx
Layout/guardas: ProtectedRoute · CRMStandaloneLayout · CRMRoleGate · Rota declarada em: pages/crm/CRMStandaloneApp.tsx

## Árvore de componentes
- LeadsPage — pages/crm/LeadsPage.tsx
  - CRMLeads — pages/CRMLeads.tsx
    - CRMPageFrame — components/crm/CRMPageFrame.tsx

## Hooks
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- usePageHeader — contexts/PageHeaderContext.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —
- useData — services/dataContext.tsx → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| rpc get_lead_full_data | — | services/crm/leadsAdminApi.ts:52 |
| rpc mark_lead_as_customer | — | services/crm/leadsAdminApi.ts:59 |
| rpc move_crm_lead_stage | — | services/crm/leadsAdminApi.ts:65 |
| rpc search_leads | — | services/crm/leadsAdminApi.ts:42 |
| tabela crm_funnel_stages | select | services/crm/leadsAdminApi.ts:32 |
