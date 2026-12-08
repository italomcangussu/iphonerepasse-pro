import React, { useEffect, useState } from 'react';
import { Bell, Download, ExternalLink, Info, Shield, Smartphone, Trash2 } from 'lucide-react';
import { DPO_CONTACT_EMAIL, PRIVACY_POLICY_VERSION } from '../../constants';
import { getPushPermissionState } from './device';
import { pushPermissionLabel, type BrowserPushPermission } from './settingsRules';
import type { PrivacyActions } from './usePrivacyActions';

/** Estado da permissão de push, relido ao voltar o foco ou a visibilidade da aba. */
const usePushPermissionState = () => {
  const [pushPermissionState, setPushPermissionState] = useState<BrowserPushPermission>(() => getPushPermissionState());

  useEffect(() => {
    const sync = () => setPushPermissionState(getPushPermissionState());
    sync();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };

    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return pushPermissionState;
};

const PrivacySection: React.FC<{ privacy: PrivacyActions }> = ({ privacy }) => {
  const pushPermissionState = usePushPermissionState();

  return (
    <div className="space-y-4">
      {/* Permissões de dispositivo */}
      <div className="ios-card p-5 space-y-4">
        <div>
          <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Permissões do dispositivo</h3>
          <p className="text-ios-footnote text-gray-500 mt-1">Status das permissões concedidas a este dispositivo.</p>
        </div>
        <div className="space-y-3">
          {/* Camera */}
          <div className="flex items-center justify-between p-3 rounded-ios-lg bg-gray-50 dark:bg-surface-dark-200">
            <div className="flex items-center gap-3">
              <Smartphone size={18} className="text-brand-500" />
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">Câmera</p>
                <p className="text-xs text-gray-500">Aberta somente quando você escolhe fotografar</p>
              </div>
            </div>
            <span className="text-xs font-medium text-gray-500">Sob demanda</span>
          </div>
          <div className="flex items-center justify-between p-3 rounded-ios-lg bg-gray-50 dark:bg-surface-dark-200">
            <div className="flex items-center gap-3">
              <Smartphone size={18} className="text-brand-500" />
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">Fotos</p>
                <p className="text-xs text-gray-500">Somente imagens escolhidas no seletor do sistema</p>
              </div>
            </div>
            <span className="text-xs font-medium text-gray-500">Via seletor</span>
          </div>
          {/* Push */}
          <div className="flex items-center justify-between p-3 rounded-ios-lg bg-gray-50 dark:bg-surface-dark-200">
            <div className="flex items-center gap-3">
              <Bell size={18} className="text-brand-500" />
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">Notificações Push</p>
                <p className="text-xs text-gray-500">Alertas de vendas finalizadas</p>
              </div>
            </div>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
              pushPermissionState === 'granted'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                : pushPermissionState === 'denied'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'
                  : 'bg-gray-100 text-gray-600 dark:bg-surface-dark-300 dark:text-surface-dark-600'
            }`}>
              {pushPermissionLabel(pushPermissionState)}
            </span>
          </div>
        </div>
      </div>

      {/* Seus dados (LGPD) */}
      <div className="ios-card p-5 space-y-4">
        <div>
          <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Seus dados</h3>
          <p className="text-ios-footnote text-gray-500 mt-1">Exercite seus direitos previstos na LGPD (art. 18).</p>
        </div>
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void privacy.exportData()}
            disabled={privacy.isExportingData}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 hover:bg-gray-50 dark:hover:bg-surface-dark-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed text-left"
          >
            <Download size={18} className="text-brand-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                {privacy.isExportingData ? 'Exportando...' : 'Exportar meus dados'}
              </p>
              <p className="text-xs text-gray-500">Baixa um arquivo JSON com todos os seus dados</p>
            </div>
          </button>

          {privacy.deletionStatus === 'pending' ? (
            <div className="p-4 rounded-ios-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 space-y-2">
              <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">Exclusão de conta agendada</p>
              {privacy.deletionScheduledAt && (
                <p className="text-xs text-rose-600 dark:text-rose-500">
                  Será excluída em: {new Date(privacy.deletionScheduledAt).toLocaleDateString('pt-BR')}
                </p>
              )}
              <button
                type="button"
                onClick={() => void privacy.cancelDeletion()}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 underline"
              >
                Cancelar exclusão
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void privacy.requestDeletion()}
              disabled={privacy.deletionStatus === 'requesting'}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-ios-lg border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition-colors disabled:opacity-60 disabled:cursor-not-allowed text-left"
            >
              <Trash2 size={18} className="text-rose-500 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                  {privacy.deletionStatus === 'requesting' ? 'Solicitando...' : 'Excluir minha conta'}
                </p>
                <p className="text-xs text-gray-500">Exclusão com janela de 30 dias para cancelar</p>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Links legais */}
      <div className="ios-card p-5 space-y-3">
        <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Documentos legais</h3>
        <a
          href="/#/legal/privacidade"
          className="flex items-center justify-between p-3 rounded-ios-lg bg-gray-50 dark:bg-surface-dark-200 hover:bg-gray-100 dark:hover:bg-surface-dark-300 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Shield size={16} className="text-brand-500" />
            <span className="text-sm font-medium text-gray-900 dark:text-white">Política de Privacidade</span>
          </div>
          <ExternalLink size={14} className="text-gray-400" />
        </a>
        <a
          href="/#/legal/termos"
          className="flex items-center justify-between p-3 rounded-ios-lg bg-gray-50 dark:bg-surface-dark-200 hover:bg-gray-100 dark:hover:bg-surface-dark-300 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Info size={16} className="text-brand-500" />
            <span className="text-sm font-medium text-gray-900 dark:text-white">Termos de Uso</span>
          </div>
          <ExternalLink size={14} className="text-gray-400" />
        </a>
        <a
          href="/#/legal/dados"
          className="flex items-center justify-between p-3 rounded-ios-lg bg-gray-50 dark:bg-surface-dark-200 hover:bg-gray-100 dark:hover:bg-surface-dark-300 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Download size={16} className="text-brand-500" />
            <span className="text-sm font-medium text-gray-900 dark:text-white">O que coletamos e por quê</span>
          </div>
          <ExternalLink size={14} className="text-gray-400" />
        </a>
        <p className="text-xs text-gray-400 pt-1">
          Versão da política: {PRIVACY_POLICY_VERSION} · Dúvidas: {DPO_CONTACT_EMAIL}
        </p>
      </div>
    </div>
  );
};

export default PrivacySection;
