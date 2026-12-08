import React, { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import Modal from '../../components/ui/Modal';
import { iosSpring } from '../../components/motion/transitions';
import { useToast } from '../../components/ui/ToastProvider';
import { useDisclosure } from '../../hooks/useDisclosure';
import { ROLE_LABELS } from '../../lib/permissions';
import { fetchUserActivityLogs, type ActivityLogRow, type UserAccessRoleRow } from '../../services/settingsApi';
import { formatDateTimeBRL } from '../../utils/inputMasks';
import {
  LOG_CATEGORY_LABELS,
  LOG_CATEGORY_OPTIONS,
  filterLogsByCategory,
  logCategoryBadgeClass,
  type LogCategory,
} from './settingsRules';

type UserLogsSectionProps = {
  accessUsers: UserAccessRoleRow[];
  isLoadingUsers: boolean;
};

const normalizeModalUser = (user: UserAccessRoleRow | null): UserAccessRoleRow =>
  user || {
    user_id: '',
    app_role: 'seller',
    display_name: '',
    email: '',
    created_at: '',
  };

const UserLogsSection: React.FC<UserLogsSectionProps> = ({ accessUsers, isLoadingUsers }) => {
  const toast = useToast();
  const [selectedLogUser, setSelectedLogUser] = useState<UserAccessRoleRow | null>(null);
  const { isOpen: isLogModalOpen, open: openLogModal, close: closeLogModal } = useDisclosure();
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [logCategory, setLogCategory] = useState<LogCategory>('all');
  const [activityLogs, setActivityLogs] = useState<ActivityLogRow[]>([]);

  const openUserLogs = async (targetUser: UserAccessRoleRow) => {
    setSelectedLogUser(targetUser);
    openLogModal();
    setLogCategory('all');
    setIsLoadingLogs(true);

    try {
      setActivityLogs(await fetchUserActivityLogs(targetUser.user_id));
    } catch (error) {
      toast.error((error as { message?: string } | null)?.message || 'Nao foi possivel carregar o log do usuario.');
      setActivityLogs([]);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const filteredLogs = useMemo(() => filterLogsByCategory(activityLogs, logCategory), [activityLogs, logCategory]);
  const selectedUser = normalizeModalUser(selectedLogUser);

  return (
    <>
      <div className="ios-card p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Log de usuarios</h3>
            <p className="text-ios-footnote text-gray-500 mt-1">Auditoria por usuario em timeline cronologica com motion.</p>
          </div>
        </div>

        {isLoadingUsers ? (
          <p className="text-ios-subhead text-gray-500">Carregando usuarios...</p>
        ) : accessUsers.length === 0 ? (
          <p className="text-ios-subhead text-gray-500">Sem usuarios para auditar.</p>
        ) : (
          <div className="space-y-2">
            {accessUsers.map((entry) => (
              <button
                key={entry.user_id}
                type="button"
                onClick={() => void openUserLogs(entry)}
                className="w-full text-left border border-gray-200 dark:border-surface-dark-300 rounded-ios-lg px-4 py-3 hover:bg-gray-50 dark:hover:bg-surface-dark-200 transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{entry.display_name}</p>
                  <p className="text-xs text-gray-500 truncate">{entry.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                    {ROLE_LABELS[entry.app_role]}
                  </span>
                  <span className="text-xs text-gray-500">Ver historico</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={isLogModalOpen}
        onClose={() => {
          if (!isLoadingLogs) {
            closeLogModal();
            setActivityLogs([]);
            setSelectedLogUser(null);
          }
        }}
        title={`Histórico cronológico - ${selectedUser.display_name || 'Usuário'}`}
        size="xl"
      >
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="text-xs text-gray-500">
              <p>{selectedUser.email}</p>
              <p>Funcao: {ROLE_LABELS[selectedUser.app_role]}</p>
            </div>

            <select
              className="ios-input md:w-56"
              value={logCategory}
              onChange={(e) => setLogCategory(e.target.value as LogCategory)}
            >
              {LOG_CATEGORY_OPTIONS.map((category) => (
                <option key={category} value={category}>{LOG_CATEGORY_LABELS[category]}</option>
              ))}
            </select>
          </div>

          {isLoadingLogs ? (
            <p className="text-ios-subhead text-gray-500">Carregando historico...</p>
          ) : filteredLogs.length === 0 ? (
            <p className="text-ios-subhead text-gray-500">Nenhum evento encontrado para este filtro.</p>
          ) : (
            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {filteredLogs.map((entry) => (
                  <m.div
                    key={`${entry.id}-${entry.occurred_at}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={iosSpring}
                    className="rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 px-4 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className={`text-xs px-2.5 py-1 rounded-full ${logCategoryBadgeClass(entry.category)}`}>
                        {entry.category || 'outros'}
                      </span>
                      <span className="text-xs text-gray-500">{formatDateTimeBRL(entry.occurred_at)}</span>
                    </div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{entry.action}</p>
                    {entry.screen ? <p className="text-xs text-gray-500 mt-1">Tela: {entry.screen}</p> : null}
                    {entry.metadata && Object.keys(entry.metadata).length > 0 ? (
                      <pre className="mt-2 text-ios-caption leading-5 bg-gray-50 dark:bg-surface-dark-200 rounded-ios p-2 overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x max-w-full text-gray-600 dark:text-surface-dark-600">
                        {JSON.stringify(entry.metadata, null, 2)}
                      </pre>
                    ) : null}
                  </m.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
};

export default UserLogsSection;
