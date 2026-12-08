import React from 'react';
import { ExternalLink, Info, RefreshCw, Shield } from 'lucide-react';
import { DPO_CONTACT_EMAIL, PRIVACY_POLICY_VERSION } from '../../constants';
import { useToast } from '../../components/ui/ToastProvider';

const AboutSection: React.FC = () => {
  const toast = useToast();

  const handleCheckForAppUpdate = async () => {
    if (!('serviceWorker' in navigator)) {
      toast.info('Não foi possível verificar atualizações.');
      return;
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      if (!reg.waiting) {
        await reg.update();
      }

      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        window.location.reload();
        return;
      }

      toast.info('O app já está na versão mais recente.', { title: 'Sem atualizações' });
    } catch {
      toast.info('Não foi possível verificar atualizações.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="ios-card p-5 space-y-4">
        <div className="text-center py-2">
          <p className="text-2xl font-bold text-gray-900 dark:text-white">iPhoneRepasse Pro</p>
          <p className="text-sm text-gray-500 mt-1">Gestão completa para lojas de iPhones</p>
          <p className="text-xs text-gray-400 mt-2">Versão {PRIVACY_POLICY_VERSION} · Build {new Date().getFullYear()}</p>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => { void handleCheckForAppUpdate(); }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 hover:bg-gray-50 dark:hover:bg-surface-dark-200 transition-colors text-left"
          >
            <RefreshCw size={18} className="text-brand-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Verificar atualizações</p>
              <p className="text-xs text-gray-500">Aplica a versão mais recente do app</p>
            </div>
          </button>

          <a
            href="/#/legal/privacidade"
            className="flex items-center justify-between px-4 py-3 rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 hover:bg-gray-50 dark:hover:bg-surface-dark-200 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Shield size={18} className="text-brand-500" />
              <span className="text-sm font-medium text-gray-900 dark:text-white">Política de Privacidade</span>
            </div>
            <ExternalLink size={14} className="text-gray-400" />
          </a>

          <a
            href="/#/legal/termos"
            className="flex items-center justify-between px-4 py-3 rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 hover:bg-gray-50 dark:hover:bg-surface-dark-200 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Info size={18} className="text-brand-500" />
              <span className="text-sm font-medium text-gray-900 dark:text-white">Termos de Uso</span>
            </div>
            <ExternalLink size={14} className="text-gray-400" />
          </a>
        </div>

        <div className="pt-2 border-t border-gray-100 dark:border-surface-dark-300">
          <p className="text-xs text-center text-gray-400">
            Suporte: {DPO_CONTACT_EMAIL}
          </p>
        </div>
      </div>
    </div>
  );
};

export default AboutSection;
