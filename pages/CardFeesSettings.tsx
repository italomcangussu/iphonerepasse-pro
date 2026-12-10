import React, { useEffect, useState } from 'react';
import { CreditCard, RotateCcw, Save } from 'lucide-react';
import { useData } from '../services/dataContext';
import type { CardFeeSettings } from '../types';
import { usePermissions } from '../contexts/PermissionsContext';
import { useToast } from '../components/ui/ToastProvider';
import { useAsyncHandler } from '../hooks/useAsyncHandler';
import { DEFAULT_CARD_FEE_SETTINGS } from '../utils/cardFees';
import {
  formatDecimalBRL,
  formatPercentBRL,
  maskDecimalInput,
  parseDecimalBRL,
} from '../utils/inputMasks';

type RateTab = 'visa_master' | 'outras' | 'link';
type FeeTab = RateTab | 'debit';
type RateInputs = Record<RateTab, string[]>;

const toRateInputs = (settings: CardFeeSettings): RateInputs => ({
  visa_master: settings.visaMasterRates.map((r) => formatDecimalBRL(r)),
  outras: settings.otherRates.map((r) => formatDecimalBRL(r)),
  link: settings.linkRates.map((r) => formatDecimalBRL(r))
});

const FEE_TABS: Array<{ tab: FeeTab; label: string; activeClassName: string }> = [
  { tab: 'visa_master', label: 'Visa / Master', activeClassName: 'border-green-500 text-green-600 dark:text-green-400 font-semibold' },
  { tab: 'outras', label: 'Outras (Elo / Hiper / Amex)', activeClassName: 'border-orange-500 text-orange-600 dark:text-orange-400 font-semibold' },
  { tab: 'link', label: 'Link de pagamento', activeClassName: 'border-purple-500 text-purple-600 dark:text-purple-400 font-semibold' },
  { tab: 'debit', label: 'Cartão Débito', activeClassName: 'border-blue-500 text-blue-600 dark:text-blue-400 font-semibold' }
];

const isValidRate = (rate: number) => Number.isFinite(rate) && rate >= 0 && rate < 100;
const toStoredRates = (inputs: string[]) => inputs.map((value) => Number(parseDecimalBRL(value).toFixed(2)));

const CardFeesSettings: React.FC = () => {
  const { cardFeeSettings, updateCardFeeSettings } = useData();
  const { can } = usePermissions();
  const toast = useToast();
  const run = useAsyncHandler();
  const canEdit = can('card_fees', 'editable');

  const [activeTab, setActiveTab] = useState<FeeTab>('visa_master');
  const [rateInputs, setRateInputs] = useState<RateInputs>(() => toRateInputs(cardFeeSettings));
  const [debitRateInput, setDebitRateInput] = useState<string>(() =>
    formatDecimalBRL(cardFeeSettings.debitRate)
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setRateInputs(toRateInputs(cardFeeSettings));
    setDebitRateInput(formatDecimalBRL(cardFeeSettings.debitRate));
  }, [cardFeeSettings]);

  const activeRates = activeTab === 'debit' ? [] : rateInputs[activeTab];

  const setActiveRate = (index: number, toValue: (current: string) => string) => {
    if (activeTab === 'debit') return;
    setRateInputs((prev) => ({
      ...prev,
      [activeTab]: prev[activeTab].map((value, idx) => (idx === index ? toValue(value) : value))
    }));
  };

  const updateRate = (index: number, nextRawValue: string) =>
    setActiveRate(index, () => maskDecimalInput(nextRawValue, { maxDecimals: 2, max: 99.99 }));

  const finalizeRate = (index: number) =>
    setActiveRate(index, (value) => (value.trim() ? formatDecimalBRL(parseDecimalBRL(value)) : '0,00'));

  const finalizeDebitRate = () => {
    setDebitRateInput((prev) => (prev.trim() ? formatDecimalBRL(parseDecimalBRL(prev)) : '0,00'));
  };

  const handleSave = async () => {
    const next: CardFeeSettings = {
      visaMasterRates: toStoredRates(rateInputs.visa_master),
      otherRates: toStoredRates(rateInputs.outras),
      linkRates: toStoredRates(rateInputs.link),
      debitRate: Number(parseDecimalBRL(debitRateInput).toFixed(2))
    };
    const allRates = [...next.visaMasterRates, ...next.otherRates, ...next.linkRates, next.debitRate];

    if (!allRates.every(isValidRate)) {
      toast.error('Revise as taxas: cada parcela deve ter valor entre 0 e 99,99.');
      return;
    }

    await run(async () => {
      await updateCardFeeSettings(next);
      toast.success('Taxas atualizadas com sucesso.');
    }, { errorMsg: 'Não foi possível atualizar as taxas.', setLoading: setIsSaving });
  };

  const handleReset = () => {
    setRateInputs(toRateInputs(DEFAULT_CARD_FEE_SETTINGS));
    setDebitRateInput(formatDecimalBRL(DEFAULT_CARD_FEE_SETTINGS.debitRate));
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h2 className="text-[28px] md:text-ios-large font-bold text-gray-900 dark:text-white tracking-tight">Editar Taxas</h2>
        <p className="text-ios-subhead text-gray-500 dark:text-surface-dark-500 mt-0.5">
          Configure taxas por bandeira, link de pagamento e parcelas para o cálculo com acréscimo.
        </p>
      </div>

      {!canEdit && (
        <div className="ios-card p-4 border border-amber-200 bg-amber-50 text-amber-700">
          Modo somente leitura: seu perfil não tem permissão para alterar as taxas.
        </div>
      )}

      <div className="ios-card p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="tablist">
          {FEE_TABS.map(({ tab, label, activeClassName }) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`ios-button-secondary min-h-[44px] ${activeTab === tab ? activeClassName : ''}`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'debit' ? (
          <div className="rounded-ios-lg border border-gray-200 dark:border-surface-dark-300 p-4 space-y-3">
            <div>
              <label htmlFor="card-fee-debit-input" className="ios-label">Taxa do cartão de débito (%)</label>
              <input
                id="card-fee-debit-input"
                type="text"
                inputMode="decimal"
                className="ios-input max-w-xs tabular-nums text-lg font-semibold"
                onFocus={(e) => e.target.select()}
                value={debitRateInput}
                disabled={!canEdit}
                placeholder="0,00"
                onChange={(e) => {
                  const masked = maskDecimalInput(e.target.value, { maxDecimals: 2, max: 99.99 });
                  setDebitRateInput(masked);
                }}
                onBlur={finalizeDebitRate}
              />
            </div>
            <span className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-surface-dark-600">
              <CreditCard size={14} />
              Acréscimo de {formatPercentBRL(debitRateInput)}
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-ios-lg border border-gray-200 dark:border-surface-dark-300">
            <table className="w-full min-w-[520px]">
              <thead className="bg-gray-50 dark:bg-surface-dark-200">
                <tr>
                  <th className="text-left p-3 text-gray-500 font-medium">Parcela</th>
                  <th className="text-left p-3 text-gray-500 font-medium">Taxa (%)</th>
                  <th className="text-left p-3 text-gray-500 font-medium">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-surface-dark-300">
                {activeRates.map((rate, index) => (
                  <tr key={`${activeTab}-${index}`}>
                    <td className="p-3 font-semibold text-brand-500">{index + 1}x</td>
                    <td className="p-3">
                      <input
                        type="text"
                        inputMode="decimal"
                        className="ios-input w-28 tabular-nums font-semibold"
                        aria-label={`Taxa ${index + 1}x (%)`}
                        onFocus={(e) => e.target.select()}
                        value={rate}
                        disabled={!canEdit}
                        placeholder="0,00"
                        onChange={(e) => updateRate(index, e.target.value)}
                        onBlur={() => finalizeRate(index)}
                      />
                    </td>
                    <td className="p-3 text-gray-600 dark:text-surface-dark-600">
                      <span className="inline-flex items-center gap-2 text-sm">
                        <CreditCard size={14} />
                        Acréscimo de {formatPercentBRL(rate)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && (
          <div className="flex items-center justify-end gap-3 pt-2">
            <button type="button" className="ios-button-secondary flex items-center gap-2 min-h-[44px]" onClick={handleReset}>
              <RotateCcw size={16} />
              Restaurar padrão
            </button>
            <button type="button" className="ios-button-primary flex items-center gap-2 min-h-[44px]" onClick={handleSave} disabled={isSaving}>
              <Save size={16} />
              {isSaving ? 'Salvando...' : 'Salvar taxas'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CardFeesSettings;
