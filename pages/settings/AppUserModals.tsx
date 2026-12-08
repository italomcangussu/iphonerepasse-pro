import React from 'react';
import Modal from '../../components/ui/Modal';
import { useData } from '../../services/dataContext';
import type { AppRole } from '../../types';
import { sellersWithoutAccess } from './settingsRules';
import type { AppUsersAdmin } from './useAppUsersAdmin';

const roleOptions: Array<{ value: AppRole; label: string }> = [
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Gerente' },
  { value: 'seller', label: 'Vendedor' },
];

type ModalProps = { admin: AppUsersAdmin };

const EditUserModal: React.FC<ModalProps> = ({ admin }) => {
  const { stores } = useData();

  return (
    <Modal
      open={admin.isEditModalOpen}
      onClose={() => {
        if (!admin.isUpdatingUser) {
          admin.closeEditModal();
        }
      }}
      title="Editar usuario"
      size="md"
      centered={false}
      onSubmit={() => void admin.updateUser()}
      footer={(
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="ios-button-secondary"
            onClick={() => {
              admin.closeEditModal();
            }}
            disabled={admin.isUpdatingUser}
          >
            Cancelar
          </button>
          <button type="submit" className="ios-button-primary" disabled={admin.isUpdatingUser}>
            {admin.isUpdatingUser ? 'Salvando...' : 'Salvar alteracoes'}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div>
          <label className="ios-label">Nome</label>
          <input
            type="text"
            className="ios-input"
            value={admin.editUserForm.name}
            onChange={(e) => admin.setEditUserForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Nome completo"
          />
        </div>
        <div>
          <label className="ios-label">Email</label>
          <input
            type="email"
            className="ios-input"
            value={admin.editUserForm.email}
            onChange={(e) => admin.setEditUserForm((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="usuario@empresa.com"
          />
        </div>
        <div>
          <label className="ios-label">Funcao</label>
          <select
            className="ios-input"
            value={admin.editUserForm.role}
            onChange={(e) => admin.setEditUserForm((prev) => ({ ...prev, role: e.target.value as AppRole }))}
          >
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        {admin.editUserForm.role !== 'admin' && (
          <div className="pt-2 border-t border-gray-100 dark:border-surface-dark-300">
            <label className="ios-label">Loja vinculada</label>
            <select
              className="ios-input"
              value={admin.editUserForm.storeId}
              onChange={(e) => admin.setEditUserForm((prev) => ({ ...prev, storeId: e.target.value }))}
            >
              <option value="">Sem loja vinculada</option>
              {stores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name} ({store.city})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Modal>
  );
};

const CreateUserModal: React.FC<ModalProps> = ({ admin }) => {
  const { stores, sellers } = useData();

  return (
    <Modal
      open={admin.isCreateModalOpen}
      onClose={() => {
        if (!admin.isCreatingUser) admin.closeCreateModal();
      }}
      title="Criar usuario"
      size="md"
      centered={false}
      onSubmit={() => void admin.createUser()}
      footer={(
        <div className="flex justify-end gap-2">
          <button type="button" className="ios-button-secondary" onClick={() => admin.closeCreateModal()} disabled={admin.isCreatingUser}>
            Cancelar
          </button>
          <button type="submit" className="ios-button-primary" disabled={admin.isCreatingUser}>
            {admin.isCreatingUser ? 'Criando...' : 'Criar usuario'}
          </button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div>
          <label className="ios-label">Nome</label>
          <input
            type="text"
            className="ios-input"
            value={admin.createUserForm.name}
            onChange={(e) => admin.setCreateUserForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Nome completo"
          />
        </div>
        <div>
          <label className="ios-label">Email</label>
          <input
            type="email"
            className="ios-input"
            value={admin.createUserForm.email}
            onChange={(e) => admin.setCreateUserForm((prev) => ({ ...prev, email: e.target.value }))}
            placeholder="usuario@empresa.com"
          />
        </div>
        <div>
          <label className="ios-label">Senha inicial</label>
          <input
            type="password"
            className="ios-input"
            value={admin.createUserForm.password}
            onChange={(e) => admin.setCreateUserForm((prev) => ({ ...prev, password: e.target.value }))}
            placeholder="Minimo 6 caracteres"
          />
        </div>
        <div>
          <label className="ios-label">Funcao</label>
          <select
            className="ios-input"
            value={admin.createUserForm.role}
            onChange={(e) => admin.setCreateUserForm((prev) => ({ ...prev, role: e.target.value as AppRole }))}
          >
            {roleOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>

        {admin.createUserForm.role !== 'admin' && (
          <div className="space-y-4 pt-2 border-t border-gray-100 dark:border-surface-dark-300">
            <div>
              <label className="ios-label">Vincular a vendedor existente (opcional)</label>
              <select
                className="ios-input font-medium text-brand-600"
                value={admin.createUserForm.sellerId}
                onChange={(e) => {
                  admin.selectSellerForNewUser(e.target.value);
                }}
              >
                <option value="">-- Criar novo registro de vendedor --</option>
                {sellersWithoutAccess(sellers)
                  .map((seller) => (
                    <option key={seller.id} value={seller.id}>
                      {seller.name}
                    </option>
                  ))}
              </select>
              <p className="text-ios-caption text-gray-400 mt-1">
                Selecione um vendedor se ele ja estiver cadastrado no modulo de Vendedores mas ainda nao tiver acesso.
              </p>
            </div>

            <div>
              <label className="ios-label">Loja vinculada</label>
              <select
                className="ios-input"
                value={admin.createUserForm.storeId}
                onChange={(e) => admin.setCreateUserForm((prev) => ({ ...prev, storeId: e.target.value }))}
              >
                <option value="">Sem loja vinculada</option>
                {stores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} ({store.city})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <p className="text-xs text-gray-500">
          O usuario e criado no Auth com email confirmado automaticamente (sem confirmacao por email).
        </p>
      </div>
    </Modal>
  );
};

/** Modais de editar e de criar usuário do app (ficam montados na tela, fora das abas). */
const AppUserModals: React.FC<ModalProps> = ({ admin }) => (
  <>
    <EditUserModal admin={admin} />
    <CreateUserModal admin={admin} />
  </>
);

export default AppUserModals;
