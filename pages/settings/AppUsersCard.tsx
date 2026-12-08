import React from 'react';
import { Edit, Plus, Trash2 } from 'lucide-react';
import { ROLE_LABELS } from '../../lib/permissions';
import type { UserAccessRoleRow } from '../../services/settingsApi';
import type { AppUsersAdmin } from './useAppUsersAdmin';

type AppUsersCardProps = {
  accessUsers: UserAccessRoleRow[];
  isLoadingUsers: boolean;
  admin: AppUsersAdmin;
};

const AppUsersCard: React.FC<AppUsersCardProps> = ({ accessUsers, isLoadingUsers, admin }) => (
  <div className="ios-card p-5">
    <div className="flex items-center justify-between gap-3 mb-4">
      <div>
        <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Usuarios do App</h3>
        <p className="text-ios-footnote text-gray-500 mt-1">Criacao de usuario Auth sem confirmacao por email.</p>
      </div>
      <button type="button" className="ios-button-primary inline-flex items-center gap-2" onClick={() => admin.openCreateModal()}>
        <Plus size={16} />
        Criar usuario
      </button>
    </div>

    {isLoadingUsers ? (
      <p className="text-ios-subhead text-gray-500">Carregando usuarios...</p>
    ) : accessUsers.length === 0 ? (
      <p className="text-ios-subhead text-gray-500">Nenhum usuario encontrado.</p>
    ) : (
      <div className="space-y-2">
        {accessUsers.map((entry) => (
          <div
            key={entry.user_id}
            className="border border-gray-200 dark:border-surface-dark-300 rounded-ios-lg px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{entry.display_name}</p>
              <p className="text-xs text-gray-500 truncate">{entry.email}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                {ROLE_LABELS[entry.app_role]}
              </span>
              <button
                type="button"
                className="ios-button-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs"
                onClick={() => admin.openEditModal(entry)}
              >
                <Edit size={14} />
                Editar
              </button>
              <button
                type="button"
                className="ios-button-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs text-red-600 border-red-200 disabled:opacity-60 disabled:cursor-not-allowed"
                disabled={admin.isRemovingUserId === entry.user_id || entry.user_id === admin.currentUserId}
                onClick={() => void admin.removeUser(entry)}
                title={entry.user_id === admin.currentUserId ? 'Nao e permitido remover a propria conta.' : undefined}
              >
                <Trash2 size={14} />
                {admin.isRemovingUserId === entry.user_id ? 'Removendo...' : 'Remover'}
              </button>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

export default AppUsersCard;
