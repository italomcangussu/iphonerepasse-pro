# /warranties — pages/Warranties.tsx
Layout/guardas: ProtectedLayout · ProtectedRoute · Rota declarada em: App.tsx

## Árvore de componentes
- Warranties — pages/Warranties.tsx
  - Combobox (ui)
  - ConfirmDialog (ui)
  - Modal (ui)

## Hooks
- useIsMobile — components/ui/Modal.tsx → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- useListboxPosition — components/ui/useListboxPosition.ts → —
- usePermissions — contexts/PermissionsContext.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —
- useSalesHistoryDemand — hooks/useDataGroupDemand.ts → —
- useDisclosure — hooks/useDisclosure.ts → —
- useData — services/dataContext.tsx → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| edge warranty-link-create | — | services/warrantiesApi.ts:38 |
| tabela app_user_activity_logs | insert | services/telemetry.ts:72 |
| tabela sales | update | services/warrantiesApi.ts:64, services/warrantiesApi.ts:79 |
