import { useEffect, useState } from 'react';
import { useAsyncHandler } from '../../hooks/useAsyncHandler';
import { fetchAccessUsers, type UserAccessRoleRow } from '../../services/settingsApi';

/** Lista de usuários do app (gestão e auditoria). Só carrega quando `enabled`. */
export const useAccessUsers = (enabled: boolean) => {
  const run = useAsyncHandler();
  const [accessUsers, setAccessUsers] = useState<UserAccessRoleRow[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);

  const reloadUsers = async () => {
    if (!enabled) return;

    await run(async () => {
      setAccessUsers(await fetchAccessUsers());
    }, { errorMsg: 'Nao foi possivel carregar usuarios.', setLoading: setIsLoadingUsers });
  };

  useEffect(() => {
    if (!enabled) return;
    void reloadUsers();
  }, [enabled]);

  return { accessUsers, isLoadingUsers, reloadUsers };
};
