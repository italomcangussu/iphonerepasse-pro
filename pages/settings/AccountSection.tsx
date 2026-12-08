import React from 'react';
import { KeyRound, LogOut, Save } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import type { AccountForms } from './useAccountForms';

type AccountSectionProps = {
  account: AccountForms;
  /** Cartão extra no fim (gestão de usuários, só para admin). */
  children?: React.ReactNode;
};

const AccountSection: React.FC<AccountSectionProps> = ({ account, children }) => {
  const { signOut } = useAuth();

  return (
    <div className="space-y-6">
      <div className="ios-card p-5">
        <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white mb-4">Dados da Conta</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="ios-label">Nome completo</label>
            <input
              type="text"
              className="ios-input"
              value={account.fullName}
              onChange={(e) => account.setFullName(e.target.value)}
              placeholder="Seu nome"
            />
          </div>
          <div>
            <label className="ios-label">Telefone</label>
            <input
              type="text"
              className="ios-input"
              value={account.phone}
              maxLength={15}
              onChange={(e) => account.setPhone(e.target.value)}
              placeholder="(00) 00000-0000"
            />
          </div>
          <div className="md:col-span-2">
            <label className="ios-label">Email de acesso</label>
            <input
              type="email"
              className="ios-input"
              value={account.email}
              onChange={(e) => account.setEmail(e.target.value)}
              placeholder="voce@email.com"
            />
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button type="button" className="ios-button-primary flex items-center gap-2" onClick={account.saveAccount} disabled={account.isSavingAccount}>
            <Save size={18} />
            {account.isSavingAccount ? 'Salvando...' : 'Salvar Dados da Conta'}
          </button>
        </div>
      </div>

      <div className="ios-card p-5">
        <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
          <KeyRound size={18} className="text-brand-500" />
          Alterar Senha
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="ios-label">Nova senha</label>
            <input
              type="password"
              className="ios-input"
              value={account.newPassword}
              onChange={(e) => account.setNewPassword(e.target.value)}
              placeholder="Minimo 6 caracteres"
            />
          </div>
          <div>
            <label className="ios-label">Confirmar nova senha</label>
            <input
              type="password"
              className="ios-input"
              value={account.confirmPassword}
              onChange={(e) => account.setConfirmPassword(e.target.value)}
              placeholder="Repita a nova senha"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" className="ios-button-primary" onClick={account.changePassword} disabled={account.isSavingPassword}>
            {account.isSavingPassword ? 'Atualizando...' : 'Atualizar Senha'}
          </button>
          <button type="button" onClick={() => void signOut()} className="ios-button-secondary text-red-600 border-red-200">
            <LogOut size={16} className="inline mr-1" />
            Sair da Conta
          </button>
        </div>
      </div>


      {children}
    </div>
  );
};

export default AccountSection;
