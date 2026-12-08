import React from 'react';
import { SETTINGS_GROUPS, impactBadgeClass, type SettingsSectionMeta, type SettingsTab } from './settingsSections';

type SettingsNavProps = {
  tabs: SettingsSectionMeta[];
  activeTab: SettingsTab;
  onSelect: (tab: SettingsTab) => void;
  roleLabel: string;
  email: string | undefined;
};

/*
 * `min-w-0` no <nav>: item de grid não encolhe abaixo do próprio min-content. Em
 * md a lista interna vira flex com `md:min-w-[250px]` por grupo (≈750px),
 * então o nav estourava para 1421px num container de 682px. O
 * `md:overflow-x-auto` não segurava porque quem não cabia era o nav, não
 * o conteúdo dele. O overflow vazava para o <main>, que é
 * `overflow-x-clip`: bastava um clique à direita para a página travar
 * deslocada, sem barra de rolagem para voltar.
 */
const SettingsNav: React.FC<SettingsNavProps> = ({ tabs, activeTab, onSelect, roleLabel, email }) => (
  <nav
    aria-label="Seções de configurações"
    className="ios-card p-3 min-w-0 lg:sticky lg:top-4"
  >
    <div className="mb-3 hidden rounded-ios-lg bg-gray-50 p-3 dark:bg-surface-dark-200 lg:block">
      <p className="text-ios-caption font-bold uppercase tracking-wide text-gray-500 dark:text-surface-dark-500">Acesso atual</p>
      <p className="mt-1 text-ios-subhead font-semibold text-gray-900 dark:text-white">{roleLabel}</p>
      <p className="mt-1 truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">{email}</p>
    </div>

    <div className="space-y-4 md:flex md:gap-3 md:overflow-x-auto overflow-y-hidden overscroll-x-contain md:space-y-0 md:pb-1 lg:block lg:space-y-5 lg:overflow-visible lg:pb-0">
      {SETTINGS_GROUPS.map((group) => {
        const groupItems = tabs.filter((tab) => tab.group === group);
        if (groupItems.length === 0) return null;

        return (
          <div key={group} className="min-w-0 space-y-2 md:min-w-[250px] lg:min-w-0">
            <p className="px-1 text-ios-caption font-bold uppercase tracking-wide text-gray-500 dark:text-surface-dark-500">{group}</p>
            <div className="space-y-2">
              {groupItems.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-label={tab.label}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onSelect(tab.id)}
                    className={`group flex min-h-[56px] w-full items-center gap-3 rounded-ios-lg border px-3 py-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                      isActive
                        ? 'border-brand-500 bg-brand-500 text-white shadow-ios26-md'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-brand-200 hover:bg-brand-50 dark:border-surface-dark-300 dark:bg-surface-dark-100 dark:text-surface-dark-700 dark:hover:border-brand-800/60 dark:hover:bg-brand-900/20'
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-ios ${
                      isActive
                        ? 'bg-white/15 text-white'
                        : 'bg-gray-100 text-brand-500 dark:bg-surface-dark-200 dark:text-brand-300'
                    }`}>
                      <Icon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-ios-subhead font-semibold leading-snug ${isActive ? 'text-white' : 'text-gray-900 dark:text-white'}`}>{tab.label}</span>
                      <span className={`mt-0.5 block truncate text-ios-caption leading-snug ${isActive ? 'text-white/75' : 'text-gray-500 dark:text-surface-dark-500'}`}>{tab.description}</span>
                    </span>
                    <span className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold leading-5 md:inline-flex ${
                      isActive
                        ? 'border-white/25 bg-white/15 text-white'
                        : impactBadgeClass(tab.impact)
                    }`}>
                      {tab.impact}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  </nav>
);

export default SettingsNav;
