import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../components/ui/ToastProvider';
import { useAsyncHandler } from '../../hooks/useAsyncHandler';
import { updateOwnAccount, updateOwnPassword } from '../../services/settingsApi';
import { formatPhone } from '../../utils/inputMasks';
import { accountDraftFromUser, buildAccountUpdate, validatePasswordChange } from './settingsRules';

const useAccountProfileForm = () => {
  const { user } = useAuth();
  const toast = useToast();
  const run = useAsyncHandler();

  const [fullName, setFullName] = useState('');
  const [phone, setPhoneValue] = useState('');
  const [email, setEmail] = useState('');
  const [isSavingAccount, setIsSavingAccount] = useState(false);

  useEffect(() => {
    const draft = accountDraftFromUser(user);
    setFullName(draft.fullName);
    setPhoneValue(draft.phone);
    setEmail(draft.email);
  }, [user]);

  const setPhone = (value: string) => setPhoneValue(formatPhone(value));

  const saveAccount = async () => {
    if (!user) return;
    if (!email.trim()) {
      toast.error('Informe um email valido.');
      return;
    }

    await run(async () => {
      const { payload, emailChanged } = buildAccountUpdate(user, { fullName, phone, email });
      await updateOwnAccount(payload);

      toast.success(emailChanged ? 'Dados salvos. Confirme o novo email na sua caixa de entrada.' : 'Dados pessoais atualizados.');
    }, { errorMsg: 'Nao foi possivel salvar os dados da conta.', setLoading: setIsSavingAccount });
  };

  return { fullName, setFullName, phone, setPhone, email, setEmail, isSavingAccount, saveAccount };
};

const usePasswordForm = () => {
  const toast = useToast();
  const run = useAsyncHandler();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const changePassword = async () => {
    const passwordError = validatePasswordChange(newPassword, confirmPassword);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }

    await run(async () => {
      await updateOwnPassword(newPassword);

      setNewPassword('');
      setConfirmPassword('');
      toast.success('Senha atualizada com sucesso.');
    }, { errorMsg: 'Nao foi possivel atualizar a senha.', setLoading: setIsSavingPassword });
  };

  return { newPassword, setNewPassword, confirmPassword, setConfirmPassword, isSavingPassword, changePassword };
};

/** Dados da própria conta e troca de senha. Vive na tela para o rascunho sobreviver à troca de aba. */
export const useAccountForms = () => ({
  ...useAccountProfileForm(),
  ...usePasswordForm(),
});

export type AccountForms = ReturnType<typeof useAccountForms>;
