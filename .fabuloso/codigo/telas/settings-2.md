# /settings — pages/Settings.tsx
Layout/guardas: ProtectedLayout · ProtectedRoute · Rota declarada em: App.tsx

## Árvore de componentes
- Settings — pages/Settings.tsx
  - AboutSection — pages/settings/AboutSection.tsx
  - AccountSection — pages/settings/AccountSection.tsx
  - AppUserModals — pages/settings/AppUserModals.tsx
    - CreateUserModal — pages/settings/AppUserModals.tsx
      - Modal (ui)
    - EditUserModal — pages/settings/AppUserModals.tsx
      - Modal (ui)
  - AppUsersCard — pages/settings/AppUsersCard.tsx
  - ControlCenterSection — pages/settings/ControlCenterSection.tsx
    - AdminShortcutsCard — pages/settings/ControlCenterSection.tsx
    - QuickShortcuts — pages/settings/ControlCenterSection.tsx
    - StoreOperationCard — pages/settings/ControlCenterSection.tsx
  - FinanceCategoriesSection — pages/settings/FinanceCategoriesSection.tsx
    - CategoryColumn — pages/settings/FinanceCategoriesSection.tsx
    - CategoryFormModal — pages/settings/FinanceCategoriesSection.tsx
      - Modal (ui)
  - NotificationsSection — pages/settings/NotificationsSection.tsx
    - PushOptIn — components/pwa/PushOptIn.tsx
      - PermissionRequest — components/pwa/PermissionRequest.tsx
  - PrivacySection — pages/settings/PrivacySection.tsx
  - RolePermissionsSection — pages/settings/RolePermissionsSection.tsx
    - RolePermissionTable — pages/settings/RolePermissionsSection.tsx
  - SettingsNav — pages/settings/SettingsNav.tsx
  - SettingsSectionHeader — pages/settings/SettingsSectionHeader.tsx
  - UserLogsSection — pages/settings/UserLogsSection.tsx
    - Modal (ui)

## Hooks
- useIsMobile — components/ui/Modal.tsx → —
- useFeedback — components/ui/ToastProvider.tsx → —
- useToast — components/ui/ToastProvider.tsx → —
- useAuth — contexts/AuthContext.tsx → —
- usePermissions — contexts/PermissionsContext.tsx → —
- useTheme — contexts/ThemeContext.tsx → —
- useAsyncHandler — hooks/useAsyncHandler.ts → —
- useConsents — hooks/useConsents.ts → user_consents(s,u,U)
- useFinanceDemand — hooks/useDataGroupDemand.ts → —
- useDialogA11y — hooks/useDialogA11y.ts → —
- useDisclosure — hooks/useDisclosure.ts → —
- usePushNotifications — hooks/usePushNotifications.ts → edge push-subscribe
- usePreviousVisitedItem — pages/settings/ControlCenterSection.tsx → —
- usePushPermissionState — pages/settings/PrivacySection.tsx → —
- useAccessUsers — pages/settings/useAccessUsers.ts → user_access_roles(s)
- useAccountForms — pages/settings/useAccountForms.ts → —
- useAccountProfileForm — pages/settings/useAccountForms.ts → —
- usePasswordForm — pages/settings/useAccountForms.ts → —
- useAppUsersAdmin — pages/settings/useAppUsersAdmin.ts → edge admin-manage-user, admin-provision-user
- useCreateUser — pages/settings/useAppUsersAdmin.ts → edge admin-provision-user
- useEditUser — pages/settings/useAppUsersAdmin.ts → edge admin-manage-user
- useRemoveUser — pages/settings/useAppUsersAdmin.ts → edge admin-manage-user
- useAccountDeletion — pages/settings/usePrivacyActions.ts → —
- useDataExport — pages/settings/usePrivacyActions.ts → —
- usePrivacyActions — pages/settings/usePrivacyActions.ts → —
- useData — services/dataContext.tsx → —

## Dados alcançados
| Recurso | Operações | Onde |
|---|---|---|
| edge admin-manage-user | — | services/adminManageUser.ts:82 |
| edge admin-provision-user | — | services/adminProvision.ts:72 |
| edge push-subscribe | — | services/pushClient.ts:208, services/pushClient.ts:229 |
| tabela app_user_activity_logs | select | services/settingsApi.ts:50 |
| tabela user_access_roles | select | services/settingsApi.ts:42 |
| tabela user_consents | select, upsert, update | hooks/useConsents.ts:110, hooks/useConsents.ts:30, hooks/useConsents.ts:80 |
