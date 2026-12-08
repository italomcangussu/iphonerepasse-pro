import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Building2, Clock3, CreditCard, KeyRound, LogOut, Moon, ShieldUser, Smartphone, Store, Sun } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { usePermissions } from '../../contexts/PermissionsContext';
import { useTheme } from '../../contexts/ThemeContext';
import { PREVIOUS_VISITED_ITEM_KEY } from '../../components/Layout';
import { parsePreviousVisitedItem, type VisitedItem } from './settingsRules';
import type { SettingsTab } from './settingsSections';

type ControlCenterSectionProps = {
  canOpenTab: (tab: SettingsTab) => boolean;
  onOpenTab: (tab: SettingsTab) => void;
};

type OpenTab = { onOpenTab: (tab: SettingsTab) => void };

const usePreviousVisitedItem = () => {
  const [previousVisitedItem, setPreviousVisitedItem] = useState<VisitedItem | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const item = parsePreviousVisitedItem(window.localStorage.getItem(PREVIOUS_VISITED_ITEM_KEY));
    if (item) setPreviousVisitedItem(item);
  }, []);

  return previousVisitedItem;
};

/** Última visita, tema e atalho para o dispositivo. */
const QuickShortcuts: React.FC<OpenTab> = ({ onOpenTab }) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const previousVisitedItem = usePreviousVisitedItem();

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <button
        type="button"
        onClick={() => previousVisitedItem && navigate(previousVisitedItem.path)}
        disabled={!previousVisitedItem}
        className="flex min-h-[72px] w-full items-center gap-3 rounded-ios-lg border border-gray-200 bg-white px-4 py-3 text-left shadow-ios26-sm transition-all hover:border-brand-200 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-55 dark:border-surface-dark-300 dark:bg-surface-dark-100 dark:hover:bg-brand-900/20"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ios bg-brand-50 text-brand-600 dark:bg-brand-900/20 dark:text-brand-300">
          <Clock3 size={19} />
        </span>
        <span className="min-w-0">
          <span className="block text-ios-caption font-bold uppercase tracking-wide text-gray-500 dark:text-surface-dark-500">Última visita</span>
          <span className="block truncate text-ios-subhead font-semibold text-gray-900 dark:text-white">
            {previousVisitedItem ? previousVisitedItem.label : 'Nenhuma'}
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        className="flex min-h-[72px] w-full items-center gap-3 rounded-ios-lg border border-gray-200 bg-white px-4 py-3 text-left shadow-ios26-sm transition-all hover:border-brand-200 hover:bg-brand-50 dark:border-surface-dark-300 dark:bg-surface-dark-100 dark:hover:bg-brand-900/20"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ios bg-gray-100 text-brand-600 dark:bg-surface-dark-200 dark:text-brand-300">
          {resolvedTheme === 'dark' ? <Sun size={19} className="text-accent-500" /> : <Moon size={19} />}
        </span>
        <span>
          <span className="block text-ios-caption font-bold uppercase tracking-wide text-gray-500 dark:text-surface-dark-500">Aparência</span>
          <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">
            {resolvedTheme === 'dark' ? 'Modo claro' : 'Modo escuro'}
          </span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => onOpenTab('notifications')}
        className="flex min-h-[72px] w-full items-center gap-3 rounded-ios-lg border border-amber-200 bg-amber-50 px-4 py-3 text-left shadow-ios26-sm transition-all hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-900/20 dark:hover:bg-amber-900/30"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ios bg-white/70 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
          <Smartphone size={19} />
        </span>
        <span>
          <span className="block text-ios-caption font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">PWA</span>
          <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Dispositivo e push</span>
        </span>
      </button>
    </div>
  );
};

const StoreOperationCard: React.FC = () => {
  const { can } = usePermissions();
  const navigate = useNavigate();

  return (
    <div className="ios-card p-4 md:p-5">
      <p className="text-ios-caption font-bold uppercase tracking-wide text-gray-500 dark:text-surface-dark-500">Operação da loja</p>
      <div className="mt-3 space-y-2">
        <button
          type="button"
          onClick={() => navigate('/profile')}
          disabled={!can('profile_store', 'visible')}
          className="flex min-h-[64px] w-full items-center justify-between gap-4 rounded-ios-lg border border-gray-200 px-4 py-3 text-left transition-all hover:border-brand-200 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-55 dark:border-surface-dark-300 dark:hover:bg-brand-900/20"
        >
          <span className="flex min-w-0 items-center gap-3">
            <Store size={19} className="shrink-0 text-brand-500" />
            <span className="min-w-0">
              <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Perfil da loja</span>
              <span className="block truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">
                {can('profile_store', 'visible') ? 'Logo, nome, contatos e dados institucionais.' : 'Seu perfil não tem acesso.'}
              </span>
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/settings/card-fees')}
          className="flex min-h-[64px] w-full items-center justify-between gap-4 rounded-ios-lg border border-gray-200 px-4 py-3 text-left transition-all hover:border-brand-200 hover:bg-brand-50 dark:border-surface-dark-300 dark:hover:bg-brand-900/20"
        >
          <span className="flex min-w-0 items-center gap-3">
            <CreditCard size={19} className="shrink-0 text-brand-500" />
            <span className="min-w-0">
              <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Taxas do cartão</span>
              <span className="block truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">
                {can('card_fees', 'editable') ? 'Configure taxas usadas no PDV.' : 'Visualize as taxas usadas no PDV.'}
              </span>
            </span>
          </span>
        </button>
      </div>
    </div>
  );
};

const AdminShortcutsCard: React.FC<ControlCenterSectionProps & { canManageCompanies: boolean }> = ({
  canOpenTab,
  onOpenTab,
  canManageCompanies,
}) => {
  const navigate = useNavigate();

  return (
    <div className="ios-card p-4 md:p-5">
      <p className="text-ios-caption font-bold uppercase tracking-wide text-gray-500 dark:text-surface-dark-500">Administração</p>
      <div className="mt-3 space-y-2">
        {canOpenTab('accounts') && (
        <button
          type="button"
          onClick={() => onOpenTab('accounts')}
          className="flex min-h-[64px] w-full items-center gap-3 rounded-ios-lg border border-gray-200 px-4 py-3 text-left transition-all hover:border-brand-200 hover:bg-brand-50 dark:border-surface-dark-300 dark:hover:bg-brand-900/20"
        >
          <KeyRound size={19} className="shrink-0 text-brand-500" />
          <span className="min-w-0">
            <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Conta e acesso</span>
            <span className="block truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">Senha, usuários e vínculos de loja.</span>
          </span>
        </button>
        )}
        {canManageCompanies && (
        <button
          type="button"
          onClick={() => navigate('/settings/companies')}
          className="flex min-h-[64px] w-full items-center gap-3 rounded-ios-lg border border-gray-200 px-4 py-3 text-left transition-all hover:border-brand-200 hover:bg-brand-50 dark:border-surface-dark-300 dark:hover:bg-brand-900/20"
        >
          <Building2 size={19} className="shrink-0 text-brand-500" />
          <span className="min-w-0">
            <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Empresas</span>
            <span className="block truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">Criar empresas, administradores e transferências.</span>
          </span>
        </button>
        )}
        {canOpenTab('finance') && (
        <button
          type="button"
          onClick={() => onOpenTab('finance')}
          className="flex min-h-[64px] w-full items-center gap-3 rounded-ios-lg border border-gray-200 px-4 py-3 text-left transition-all hover:border-brand-200 hover:bg-brand-50 dark:border-surface-dark-300 dark:hover:bg-brand-900/20"
        >
          <Banknote size={19} className="shrink-0 text-brand-500" />
          <span className="min-w-0">
            <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Financeiro</span>
            <span className="block truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">Categorias de entrada e saída.</span>
          </span>
        </button>
        )}
        {canOpenTab('permissions') && (
        <button
          type="button"
          onClick={() => onOpenTab('permissions')}
          className="flex min-h-[64px] w-full items-center gap-3 rounded-ios-lg border border-rose-200 px-4 py-3 text-left transition-all hover:bg-rose-50 dark:border-rose-800/70 dark:hover:bg-rose-900/20"
        >
          <ShieldUser size={19} className="shrink-0 text-rose-600 dark:text-rose-300" />
          <span className="min-w-0">
            <span className="block text-ios-subhead font-semibold text-gray-900 dark:text-white">Permissões por função</span>
            <span className="block truncate text-ios-caption text-gray-500 dark:text-surface-dark-500">Controle crítico de acesso.</span>
          </span>
        </button>
        )}
      </div>
    </div>
  );
};

const ControlCenterSection: React.FC<ControlCenterSectionProps> = ({ canOpenTab, onOpenTab }) => {
  const { signOut, tenant } = useAuth();
  const canManageCompanies = Boolean(tenant?.canCreateTenants || tenant?.tenants.some((company) => company.role === 'admin'));
  const showAdminShortcuts = canOpenTab('accounts') || canOpenTab('finance') || canOpenTab('permissions') || canManageCompanies;

  return (
    <div className="space-y-4">
      <QuickShortcuts onOpenTab={onOpenTab} />

      <div className="grid gap-4 xl:grid-cols-2">
        <StoreOperationCard />
        {showAdminShortcuts && (
          <AdminShortcutsCard canOpenTab={canOpenTab} onOpenTab={onOpenTab} canManageCompanies={canManageCompanies} />
        )}
      </div>

      <button
        type="button"
        onClick={() => void signOut()}
        className="flex min-h-[56px] w-full items-center gap-3 rounded-ios-lg border border-red-200 bg-red-50 px-4 py-3 text-left text-red-600 transition-colors hover:bg-red-100 dark:border-red-900/60 dark:bg-red-900/20 dark:text-red-300 dark:hover:bg-red-900/30"
      >
        <LogOut size={19} className="shrink-0" />
        <span className="text-ios-subhead font-semibold">Sair da conta</span>
      </button>
    </div>
  );
};

export default ControlCenterSection;
