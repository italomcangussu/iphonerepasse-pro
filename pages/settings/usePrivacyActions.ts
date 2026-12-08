import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../components/ui/ToastProvider';
import {
  cancelAccountDeletion,
  getAccessToken,
  requestAccountDeletion,
  requestUserDataExport,
} from '../../services/settingsApi';

export type DeletionStatus = 'idle' | 'requesting' | 'pending' | 'cancelled';

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
};

const useDataExport = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [isExportingData, setIsExportingData] = useState(false);

  const exportData = async () => {
    if (!user) return;
    setIsExportingData(true);
    try {
      const token = await getAccessToken();
      if (!token) { toast.error('Sessão expirada. Faça login novamente.'); return; }

      const res = await requestUserDataExport(token);
      if (!res.ok) { toast.error('Não foi possível exportar os dados. Tente novamente.'); return; }

      downloadBlob(await res.blob(), `iphonerepasse-dados-${new Date().toISOString().split('T')[0]}.json`);
      toast.success('Dados exportados com sucesso.', { title: 'Exportação concluída' });
    } catch {
      toast.error('Erro ao exportar dados. Tente novamente.');
    } finally {
      setIsExportingData(false);
    }
  };

  return { isExportingData, exportData };
};

const useAccountDeletion = () => {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const [deletionStatus, setDeletionStatus] = useState<DeletionStatus>('idle');
  const [deletionScheduledAt, setDeletionScheduledAt] = useState<string | null>(null);

  const requestDeletion = async () => {
    if (!user) return;
    const confirmed = await toast.confirm({
      title: 'Solicitar exclusão da conta',
      description: 'Sua conta será desativada agora e excluída permanentemente em 30 dias. Você pode cancelar a solicitação antes do prazo.',
      confirmLabel: 'Solicitar exclusão',
      variant: 'danger',
    });
    if (!confirmed) return;

    setDeletionStatus('requesting');
    try {
      const token = await getAccessToken();
      if (!token) { toast.error('Sessão expirada.'); setDeletionStatus('idle'); return; }

      const json = await requestAccountDeletion(token);
      if (json.ok) {
        setDeletionStatus('pending');
        setDeletionScheduledAt(json.scheduled_delete_at ?? null);
        toast.info(json.message ?? 'Conta agendada para exclusão.', { title: 'Exclusão solicitada', durationMs: 8000 });
        await signOut();
      } else {
        toast.error('Não foi possível solicitar a exclusão. Tente novamente.');
        setDeletionStatus('idle');
      }
    } catch {
      toast.error('Erro ao solicitar exclusão.');
      setDeletionStatus('idle');
    }
  };

  const cancelDeletion = async () => {
    if (!user) return;
    try {
      const token = await getAccessToken();
      if (!token) return;

      const json = await cancelAccountDeletion(token);
      if (json.ok) {
        setDeletionStatus('idle');
        setDeletionScheduledAt(null);
        toast.success('Exclusão de conta cancelada.', { title: 'Cancelado' });
      }
    } catch {
      toast.error('Erro ao cancelar exclusão.');
    }
  };

  return { deletionStatus, deletionScheduledAt, requestDeletion, cancelDeletion };
};

/** Direitos LGPD: exportar os próprios dados e pedir/cancelar a exclusão da conta. */
export const usePrivacyActions = () => ({
  ...useDataExport(),
  ...useAccountDeletion(),
});

export type PrivacyActions = ReturnType<typeof usePrivacyActions>;
