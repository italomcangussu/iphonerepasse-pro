import type React from 'react';
import { Activity, Banknote, Bell, Info, KeyRound, Settings2, Shield, ShieldUser } from 'lucide-react';
import type { PermissionAction, PermissionKey } from '../../lib/permissions';

export type SettingsTab = 'menu' | 'accounts' | 'logs' | 'permissions' | 'finance' | 'privacy' | 'notifications' | 'about';
export type SettingsGroup = 'Geral' | 'Administração' | 'Sistema';
export type SettingsImpact = 'Rotina' | 'Sensível' | 'Crítico';

export type SettingsSectionMeta = {
  id: SettingsTab;
  label: string;
  description: string;
  group: SettingsGroup;
  impact: SettingsImpact;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  /** Aba só aparece para quem tem esta permissão visível. */
  permissionKey?: PermissionKey;
};

export const SETTINGS_GROUPS: SettingsGroup[] = ['Geral', 'Administração', 'Sistema'];

export const SETTINGS_SECTIONS: SettingsSectionMeta[] = [
  {
    id: 'menu',
    label: 'Central de controle',
    description: 'Atalhos rápidos, perfil atual e preferências de rotina.',
    group: 'Geral',
    impact: 'Rotina',
    icon: Settings2,
  },
  {
    id: 'notifications',
    label: 'Dispositivo e notificações',
    description: 'Push, instalação PWA e permissões usadas neste aparelho.',
    group: 'Geral',
    impact: 'Sensível',
    icon: Bell,
  },
  {
    id: 'privacy',
    label: 'Privacidade e dados',
    description: 'LGPD, exportação, documentos legais e exclusão de conta.',
    group: 'Geral',
    impact: 'Crítico',
    icon: Shield,
  },
  {
    id: 'finance',
    label: 'Financeiro',
    description: 'Categorias, taxas e preferências financeiras da operação.',
    group: 'Administração',
    impact: 'Sensível',
    icon: Banknote,
    permissionKey: 'finance',
  },
  {
    id: 'accounts',
    label: 'Conta e acesso',
    description: 'Senha, dados da conta e provisionamento de usuários.',
    group: 'Administração',
    impact: 'Crítico',
    icon: KeyRound,
    permissionKey: 'settings_accounts',
  },
  {
    id: 'logs',
    label: 'Auditoria',
    description: 'Histórico cronológico de ações por usuário.',
    group: 'Administração',
    impact: 'Sensível',
    icon: Activity,
    permissionKey: 'user_logs',
  },
  {
    id: 'permissions',
    label: 'Permissões por função',
    description: 'Controle de visibilidade, edição e exclusão por perfil.',
    group: 'Administração',
    impact: 'Crítico',
    icon: ShieldUser,
    permissionKey: 'permissions_privacy',
  },
  {
    id: 'about',
    label: 'Sobre',
    description: 'Versão, atualização do app, suporte e documentos.',
    group: 'Sistema',
    impact: 'Rotina',
    icon: Info,
  },
];

/** Seções que o perfil pode abrir: as sem permissão exigida e as com permissão visível. */
export const visibleSettingsSections = (
  can: (key: PermissionKey, action: PermissionAction) => boolean
): SettingsSectionMeta[] =>
  SETTINGS_SECTIONS.filter((section) => !section.permissionKey || can(section.permissionKey, 'visible'));

export const impactBadgeClass = (impact: SettingsImpact): string => {
  if (impact === 'Crítico') return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-900/20 dark:text-rose-300';
  if (impact === 'Sensível') return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-900/20 dark:text-amber-300';
  return 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-800/60 dark:bg-brand-900/20 dark:text-brand-300';
};
