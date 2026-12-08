import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../services/dataContext';
import { useToast } from '../../components/ui/ToastProvider';
import { useAsyncHandler } from '../../hooks/useAsyncHandler';
import { useDisclosure } from '../../hooks/useDisclosure';
import { adminProvisionUser } from '../../services/adminProvision';
import { adminDeleteUser, adminUpdateUser } from '../../services/adminManageUser';
import type { UserAccessRoleRow } from '../../services/settingsApi';
import {
  EMPTY_CREATE_USER_FORM,
  EMPTY_EDIT_USER_FORM,
  applySellerToNewUser,
  editFormFromUser,
  toProvisionPayload,
  toUpdateUserPayload,
  validateNewUser,
  validateUserEdit,
  type CreateUserForm,
  type EditUserForm,
} from './settingsRules';

type ReloadAll = () => Promise<unknown>;

const useCreateUser = (reloadAll: ReloadAll) => {
  const { sellers } = useData();
  const toast = useToast();
  const run = useAsyncHandler();
  const createModal = useDisclosure();
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [createUserForm, setCreateUserForm] = useState<CreateUserForm>(EMPTY_CREATE_USER_FORM);

  const createUser = async () => {
    const formError = validateNewUser(createUserForm);
    if (formError) {
      toast.error(formError);
      return;
    }

    await run(async () => {
      await adminProvisionUser(toProvisionPayload(createUserForm));
      await reloadAll();
      setCreateUserForm(EMPTY_CREATE_USER_FORM);
      createModal.close();
      toast.success('Usuario criado com sucesso.');
    }, { errorMsg: 'Nao foi possivel criar o usuario.', setLoading: setIsCreatingUser });
  };

  const selectSellerForNewUser = (sellerId: string) => {
    setCreateUserForm(applySellerToNewUser(createUserForm, sellers, sellerId));
  };

  return {
    isCreateModalOpen: createModal.isOpen,
    openCreateModal: createModal.open,
    closeCreateModal: createModal.close,
    isCreatingUser,
    createUserForm,
    setCreateUserForm,
    selectSellerForNewUser,
    createUser,
  };
};

const useEditUser = (reloadAll: ReloadAll) => {
  const { sellers } = useData();
  const toast = useToast();
  const run = useAsyncHandler();
  const editModal = useDisclosure();
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  const [editUserForm, setEditUserForm] = useState<EditUserForm>(EMPTY_EDIT_USER_FORM);

  const closeEditModal = () => {
    editModal.close();
    setEditUserForm(EMPTY_EDIT_USER_FORM);
  };

  const openEditModal = (entry: UserAccessRoleRow) => {
    setEditUserForm(editFormFromUser(entry, sellers));
    editModal.open();
  };

  const updateUser = async () => {
    const formError = validateUserEdit(editUserForm);
    if (formError) {
      toast.error(formError);
      return;
    }

    await run(async () => {
      await adminUpdateUser(toUpdateUserPayload(editUserForm));
      await reloadAll();
      closeEditModal();
      toast.success('Usuario atualizado com sucesso.');
    }, { errorMsg: 'Nao foi possivel atualizar o usuario.', setLoading: setIsUpdatingUser });
  };

  return {
    isEditModalOpen: editModal.isOpen,
    openEditModal,
    closeEditModal,
    isUpdatingUser,
    editUserForm,
    setEditUserForm,
    updateUser,
  };
};

const useRemoveUser = (reloadAll: ReloadAll) => {
  const { user } = useAuth();
  const toast = useToast();
  const run = useAsyncHandler();
  const [isRemovingUserId, setIsRemovingUserId] = useState<string | null>(null);

  const removeUser = async (entry: UserAccessRoleRow) => {
    if (entry.user_id === user?.id) {
      toast.error('Nao e permitido remover a propria conta.');
      return;
    }

    const confirmed = await toast.confirm({
      title: 'Remover Usuario',
      description: `Deseja realmente remover o usuario "${entry.display_name}"? Esta acao tambem removera o vendedor vinculado, quando existir.`,
      confirmLabel: 'Remover',
      variant: 'danger'
    });

    if (!confirmed) return;

    setIsRemovingUserId(entry.user_id);
    await run(async () => {
      const response = await adminDeleteUser({ userId: entry.user_id });
      await reloadAll();
      toast.success(
        response.removedSellerId
          ? 'Usuario e vendedor vinculado removidos com sucesso.'
          : 'Usuario removido com sucesso.'
      );
    }, 'Nao foi possivel remover o usuario.');
    setIsRemovingUserId(null);
  };

  return { currentUserId: user?.id, isRemovingUserId, removeUser };
};

/**
 * Criar, editar e remover usuários do app (edge functions só aceitam admin).
 * Vive na tela para o rascunho do novo usuário sobreviver à troca de aba.
 */
export const useAppUsersAdmin = (reloadUsers: () => Promise<void>) => {
  const { refreshData } = useData();
  const reloadAll = () => Promise.all([reloadUsers(), refreshData()]);

  return {
    ...useCreateUser(reloadAll),
    ...useEditUser(reloadAll),
    ...useRemoveUser(reloadAll),
  };
};

export type AppUsersAdmin = ReturnType<typeof useAppUsersAdmin>;
