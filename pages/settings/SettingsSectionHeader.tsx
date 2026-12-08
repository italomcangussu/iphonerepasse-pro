import React from 'react';
import { impactBadgeClass, type SettingsSectionMeta } from './settingsSections';

const SettingsSectionHeader: React.FC<{ section: SettingsSectionMeta }> = ({ section }) => {
  const Icon = section.icon;
  return (
    <div className="ios-card p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-ios-xl bg-brand-50 text-brand-600 dark:bg-brand-900/20 dark:text-brand-300">
            <Icon size={22} />
          </div>
          <div className="min-w-0">
            <h2 id="settings-section-title" className="text-ios-title-2 font-bold tracking-tight text-gray-900 dark:text-white">{section.label}</h2>
            <p className="mt-1 max-w-[65ch] text-ios-subhead text-gray-500 dark:text-surface-dark-500">{section.description}</p>
          </div>
        </div>
        <span className={`w-fit rounded-full border px-3 py-1 text-ios-caption font-bold ${impactBadgeClass(section.impact)}`}>
          {section.impact}
        </span>
      </div>
    </div>
  );
};

export default SettingsSectionHeader;
