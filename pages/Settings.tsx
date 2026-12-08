import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldUser } from 'lucide-react';
import { useConsents } from '../hooks/useConsents';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../contexts/PermissionsContext';
import { useFinanceDemand } from '../hooks/useDataGroupDemand';
import { ROLE_LABELS } from '../lib/permissions';
import { SETTINGS_SECTIONS, visibleSettingsSections, type SettingsTab } from './settings/settingsSections';
import { useAccessUsers } from './settings/useAccessUsers';
import { useAccountForms } from './settings/useAccountForms';
import { useAppUsersAdmin } from './settings/useAppUsersAdmin';
import { usePrivacyActions } from './settings/usePrivacyActions';
import SettingsNav from './settings/SettingsNav';
import SettingsSectionHeader from './settings/SettingsSectionHeader';
import ControlCenterSection from './settings/ControlCenterSection';
import FinanceCategoriesSection from './settings/FinanceCategoriesSection';
import PrivacySection from './settings/PrivacySection';
import NotificationsSection from './settings/NotificationsSection';
import AboutSection from './settings/AboutSection';
import AccountSection from './settings/AccountSection';
import AppUsersCard from './settings/AppUsersCard';
import AppUserModals from './settings/AppUserModals';
import UserLogsSection from './settings/UserLogsSection';
import RolePermissionsSection from './settings/RolePermissionsSection';

const Settings: React.FC = () => {
  const { user, role } = useAuth();
  const { can } = usePermissions();
  useConsents(user?.id);
  useFinanceDemand();

  // Criar/editar usuários passa pela edge function admin-provision-user, que só aceita admin.
  const isAdmin = role === 'admin';
  const canSeeUserList = isAdmin || can('user_logs', 'visible');

  // Rascunhos e estados de ação ficam na tela (não na aba) para sobreviverem à troca de aba.
  const { accessUsers, isLoadingUsers, reloadUsers } = useAccessUsers(canSeeUserList);
  const account = useAccountForms();
  const usersAdmin = useAppUsersAdmin(reloadUsers);
  const privacy = usePrivacyActions();

  const [activeTab, setActiveTab] = useState<SettingsTab>('menu');

  const tabs = useMemo(() => visibleSettingsSections(can), [can]);
  const canOpenTab = useCallback((tab: SettingsTab) => tabs.some((section) => section.id === tab), [tabs]);

  useEffect(() => {
    if (tabs.some((tab) => tab.id === activeTab)) return;
    setActiveTab('menu');
  }, [activeTab, tabs]);

  const roleLabel = useMemo(() => ROLE_LABELS[role || 'seller'], [role]);
  const activeSection = useMemo(
    () => tabs.find((tab) => tab.id === activeTab) || tabs[0] || SETTINGS_SECTIONS[0],
    [activeTab, tabs]
  );

  // Só renderiza aba permitida: se a permissão sumir, o efeito acima volta para a central.
  const sectionContent: Record<SettingsTab, () => React.ReactNode> = {
    menu: () => <ControlCenterSection canOpenTab={canOpenTab} onOpenTab={setActiveTab} />,
    finance: () => <FinanceCategoriesSection />,
    privacy: () => <PrivacySection privacy={privacy} />,
    notifications: () => <NotificationsSection />,
    about: () => <AboutSection />,
    accounts: () => (
      <AccountSection account={account}>
        {isAdmin && <AppUsersCard accessUsers={accessUsers} isLoadingUsers={isLoadingUsers} admin={usersAdmin} />}
      </AccountSection>
    ),
    logs: () => <UserLogsSection accessUsers={accessUsers} isLoadingUsers={isLoadingUsers} />,
    permissions: () => <RolePermissionsSection />,
  };

  return (
    <div className="mx-auto max-w-[1280px] space-y-5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
      <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-ios-title-1 font-bold tracking-tight text-gray-900 dark:text-white md:text-ios-large">Configurações</h1>
          <p className="mt-1 max-w-[65ch] text-ios-subhead text-gray-500 dark:text-surface-dark-500">
            Acessos, notificações, privacidade e regras da operação.
          </p>
        </div>
        <div className="inline-flex w-fit items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-2 text-ios-footnote font-semibold text-gray-700 shadow-ios26-sm dark:border-surface-dark-300 dark:bg-surface-dark-100 dark:text-surface-dark-700">
          <ShieldUser size={15} className="text-brand-500" />
          Perfil atual: <span className="text-gray-950 dark:text-white">{roleLabel}</span>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <SettingsNav tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} roleLabel={roleLabel} email={user?.email} />

        <section className="min-w-0 space-y-5" aria-labelledby="settings-section-title">
          <SettingsSectionHeader section={activeSection} />

          {canOpenTab(activeTab) && sectionContent[activeTab]()}
        </section>
      </div>

      <AppUserModals admin={usersAdmin} />
    </div>
  );
};

export default Settings;
