import React from 'react';
import { Smartphone } from 'lucide-react';
import PushOptIn from '../../components/pwa/PushOptIn';
import { isIOSDevice, isStandaloneDisplayMode } from './device';

const NotificationsSection: React.FC = () => (
  <div className="space-y-4">
    <div className="ios-card p-5 space-y-4">
      <div>
        <h3 className="text-ios-title-3 font-bold text-gray-900 dark:text-white">Notificações Push</h3>
        <p className="text-ios-footnote text-gray-500 mt-1">
          Receba alertas mesmo com o app em segundo plano. Disponível apenas quando instalado na Tela de Início.
        </p>
      </div>
      <PushOptIn variant="card" />
      <div className="rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 bg-gray-50/70 dark:bg-surface-dark-200 p-4">
        <p className="text-xs font-semibold text-gray-700 dark:text-surface-dark-700 mb-2">Tipos de notificação disponíveis:</p>
        <ul className="space-y-1 text-xs text-gray-600 dark:text-surface-dark-600">
          <li>• <strong>Nova venda registrada</strong> — confirmação de venda no PDV</li>
        </ul>
      </div>
      {isIOSDevice() && !isStandaloneDisplayMode() && (
        <div className="flex items-start gap-3 p-3 rounded-ios-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
          <Smartphone size={16} className="text-amber-600 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-700 dark:text-amber-400">
            No iPhone, as notificações push só funcionam quando o app está instalado na Tela de Início via Safari → Compartilhar → Adicionar à Tela de Início.
          </p>
        </div>
      )}
    </div>
  </div>
);

export default NotificationsSection;
