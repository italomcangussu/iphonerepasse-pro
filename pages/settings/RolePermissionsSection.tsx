import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { usePermissions } from '../../contexts/PermissionsContext';
import { useAsyncHandler } from '../../hooks/useAsyncHandler';
import { PERMISSION_DEFINITIONS, ROLE_LABELS, type PermissionAction, type PermissionKey, type PermissionState } from '../../lib/permissions';
import type { AppRole } from '../../types';
import { buildPermissionPatch } from './settingsRules';

type PermissionToggle = {
  targetRole: AppRole;
  permissionKey: PermissionKey;
  action: PermissionAction;
};

type RolePermissionTableProps = {
  targetRole: AppRole;
  rolePermissions: Record<PermissionKey, PermissionState>;
  updatingPermissionId: string | null;
  /** Linha do admin e quem não pode editar permissões: só leitura. */
  isLocked: boolean;
  onToggle: (toggle: PermissionToggle, checked: boolean) => void;
};

const RolePermissionTable: React.FC<RolePermissionTableProps> = ({
  targetRole,
  rolePermissions,
  updatingPermissionId,
  isLocked,
  onToggle,
}) => (
    <div className="border border-gray-200 dark:border-surface-dark-300 rounded-ios-xl overflow-hidden">
      <div className="px-4 py-3 bg-gray-50 dark:bg-surface-dark-200 border-b border-gray-200 dark:border-surface-dark-300 flex items-center gap-2">
        <Users size={16} className="text-brand-500" />
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{ROLE_LABELS[targetRole]}</p>
      </div>

      <div className="table-scroll-x">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100 dark:border-surface-dark-300">
              <th className="px-4 py-3 font-medium">Modulo</th>
              <th className="px-4 py-3 font-medium">Visivel</th>
              <th className="px-4 py-3 font-medium">Editavel</th>
              <th className="px-4 py-3 font-medium">Excluivel</th>
            </tr>
          </thead>
          <tbody>
            {PERMISSION_DEFINITIONS.map((permission) => {
              const current = rolePermissions[permission.key];
              return (
                <tr key={`${targetRole}-${permission.key}`} className="border-b border-gray-100 dark:border-surface-dark-300 last:border-b-0">
                  <td className="px-4 py-3 text-gray-900 dark:text-white">{permission.label}</td>
                  {(['visible', 'editable', 'deletable'] as PermissionAction[]).map((action) => {
                    const toggleId = `${targetRole}:${permission.key}:${action}`;
                    const isUpdating = updatingPermissionId === toggleId;
                    const checked = current[action];
                    const disableByRule = action !== 'visible' && !current.visible;
    
                    return (
                      <td key={toggleId} className="px-4 py-3">
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isUpdating || disableByRule || isLocked}
                            onChange={(event) => {
                              onToggle({ targetRole, permissionKey: permission.key, action }, event.target.checked);
                            }}
                          />
                          <span className="text-xs text-gray-500">{checked ? 'Sim' : 'Nao'}</span>
                        </label>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
);

const RolePermissionsSection: React.FC = () => {
  const { matrix, updatePermission, isLoading: isPermissionsLoading, can } = usePermissions();
  const run = useAsyncHandler();
  const canEditPermissions = can('permissions_privacy', 'editable');
  const [updatingPermissionId, setUpdatingPermissionId] = useState<string | null>(null);

  const handlePermissionChange = async ({ targetRole, permissionKey, action }: PermissionToggle, checked: boolean) => {
    const opKey = `${targetRole}:${permissionKey}:${action}`;
    setUpdatingPermissionId(opKey);
    await run(async () => {
      await updatePermission(targetRole, permissionKey, buildPermissionPatch(matrix[targetRole][permissionKey], action, checked));
    }, 'Nao foi possivel atualizar permissao.');
    setUpdatingPermissionId(null);
  };

  return (
    <div className="ios-card p-5 space-y-6">
      <div>
        <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Permissões por função</h3>
        <p className="text-ios-footnote text-gray-500 mt-1">
          Controle por funcao o que fica visivel, editavel ou excluivel no app.
        </p>
      </div>

      {isPermissionsLoading ? (
        <p className="text-ios-subhead text-gray-500">Carregando permissoes...</p>
      ) : (
        <div className="space-y-6">
          <div className="rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 bg-gray-50/70 dark:bg-surface-dark-200 p-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">Mapeamento atual de permissões de dispositivo</p>
            <div className="mt-2 space-y-1 text-xs text-gray-600 dark:text-surface-dark-600">
              <p>• Câmera e Fotos: usadas no cadastro/edição de aparelho em Estoque e na troca do PDV (componente `StockFormModal`).</p>
              <p>• Push: solicitada manualmente em Configurações &gt; Menu &gt; Notificações Push.</p>
            </div>
          </div>

          {(Object.keys(ROLE_LABELS) as AppRole[]).map((targetRole) => (
            <RolePermissionTable
              key={targetRole}
              targetRole={targetRole}
              rolePermissions={matrix[targetRole]}
              updatingPermissionId={updatingPermissionId}
              isLocked={targetRole === 'admin' || !canEditPermissions}
              onToggle={(toggle, checked) => void handlePermissionChange(toggle, checked)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default RolePermissionsSection;
