import { plural } from '../utils/plural';
import React, { useMemo, useState } from 'react';
import { Calculator as CalcIcon, Copy, CreditCard, Instagram, Link2, MessageCircle, Settings, X } from 'lucide-react';
import { useToast } from '../components/ui/ToastProvider';
import { formatDecimalBRL, maskDecimalInput, parseDecimalBRL } from '../utils/inputMasks';
import {
  CALCULATOR_PROFILES,
  getCalculatorProfile,
  readStoredRates,
  simulateInstallments,
  simulationLabel,
  type CalculatorProfile,
  type SimulationResult
} from './calculator/calculatorProfiles';

const INSTAGRAM_DIRECT_MAX_CHARACTERS = 1000;

type ShareMode = 'ALL' | 'SELECTED';
type RateInputs = Record<CalculatorProfile, string[]>;

interface InstagramSimulationTextResult {
  text: string;
  truncated: boolean;
}

const formatCurrency = (currencyValue: number): string => (
  currencyValue.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  })
);

const browserStorage = (): Storage | null => (typeof window === 'undefined' ? null : window.localStorage);

const loadRateInputs = (): RateInputs =>
  Object.fromEntries(
    CALCULATOR_PROFILES.map((config) => [
      config.id,
      readStoredRates(browserStorage(), config.storageKey, config.defaultRates).map((rate) => formatDecimalBRL(rate))
    ])
  ) as RateInputs;

const profileButtonClass = (isActive: boolean, activeClassName: string) =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-ios-lg border-2 px-2 py-2.5 text-sm font-bold transition-all ${
    isActive
      ? activeClassName
      : 'border-gray-200 text-gray-500 hover:border-gray-300 dark:border-surface-dark-300 dark:text-surface-dark-500'
  }`;

const Calculator: React.FC = () => {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [profile, setProfile] = useState<CalculatorProfile>('STD');
  const [configProfile, setConfigProfile] = useState<CalculatorProfile>('STD');
  const [showConfig, setShowConfig] = useState(false);
  const [shareMode, setShareMode] = useState<ShareMode>('ALL');
  const [selectedInstallments, setSelectedInstallments] = useState<number[]>([]);
  const [rateInputs, setRateInputs] = useState<RateInputs>(loadRateInputs);

  const profileConfig = getCalculatorProfile(profile);
  const profileLabel = profileConfig.label;
  const isDebit = profile === 'DEBIT';
  const value = parseDecimalBRL(amount);
  const hasValidAmount = value > 0;

  const simulations = useMemo<SimulationResult[]>(
    () => simulateInstallments(value, rateInputs[profile]),
    [rateInputs, profile, value]
  );

  const changeProfile = (nextProfile: CalculatorProfile) => {
    setProfile(nextProfile);
    // Cada forma tem sua quantidade de parcelas: a seleção antiga não vale para a nova tabela.
    setSelectedInstallments([]);
  };

  const openConfig = () => {
    setConfigProfile(profile);
    setShowConfig(true);
  };

  const closeConfig = () => {
    // Fechar sem salvar descarta o que foi digitado.
    setRateInputs(loadRateInputs());
    setShowConfig(false);
  };

  const saveRates = () => {
    CALCULATOR_PROFILES.forEach((config) => {
      window.localStorage.setItem(config.storageKey, JSON.stringify(rateInputs[config.id].map(parseDecimalBRL)));
    });
    setShowConfig(false);
    toast.success('Taxas salvas com sucesso!');
  };

  const toggleInstallmentSelection = (installments: number): void => {
    setSelectedInstallments((currentSelection) => {
      if (currentSelection.includes(installments)) {
        return currentSelection.filter((item) => item !== installments);
      }

      return [...currentSelection, installments].sort((a, b) => a - b);
    });
  };

  const toggleAllInstallmentsSelection = (): void => {
    const allInstallments = simulations.map((item) => item.installments);
    setSelectedInstallments((currentSelection) => (
      currentSelection.length === allInstallments.length ? [] : allInstallments
    ));
  };

  const getSimulationItemsForSharing = (): SimulationResult[] => {
    if (shareMode === 'ALL') return simulations;
    return simulations.filter((item) => selectedInstallments.includes(item.installments));
  };

  const buildWhatsAppSimulationText = (items: SimulationResult[]): string => {
    const generationDate = new Date().toLocaleString('pt-BR');
    const simulationLines = items.flatMap((item, index) => {
      const lines = [
        `*${simulationLabel(profile, item.installments)}*`,
        `Parcela: ${formatCurrency(item.installmentValue)}`,
        `Total: ${formatCurrency(item.total)}`
      ];

      if (index < items.length - 1) {
        lines.push('--------');
      }

      return lines;
    });

    const installmentsTitle = shareMode === 'ALL'
      ? '*Parcelas disponiveis*'
      : '*Parcelas selecionadas*';

    return [
      '*Simulacao de Parcelamento*',
      '',
      `Forma: *${profileLabel}*`,
      `Valor liquido desejado: *${formatCurrency(value)}*`,
      '',
      installmentsTitle,
      '',
      ...simulationLines,
      '',
      `Gerado em: ${generationDate}`
    ].join('\n');
  };

  const buildInstagramSimulationText = (items: SimulationResult[]): InstagramSimulationTextResult => {
    const generationDate = new Date().toLocaleString('pt-BR');
    const installmentsTitle = shareMode === 'ALL' ? 'Parcelas:' : 'Parcelas selecionadas:';

    const simulationLines = items.map((item) => (
      `${simulationLabel(profile, item.installments)}: ${formatCurrency(item.installmentValue)} (total ${formatCurrency(item.total)})`
    ));

    const headerLines = [
      'Simulacao de parcelamento',
      `${profileLabel} | Valor: ${formatCurrency(value)}`,
      installmentsTitle
    ];

    const withFooter = [
      ...headerLines,
      ...simulationLines,
      `Gerado: ${generationDate}`
    ].join('\n');

    if (withFooter.length <= INSTAGRAM_DIRECT_MAX_CHARACTERS) {
      return { text: withFooter, truncated: false };
    }

    const withoutFooter = [
      ...headerLines,
      ...simulationLines
    ].join('\n');

    if (withoutFooter.length <= INSTAGRAM_DIRECT_MAX_CHARACTERS) {
      return { text: withoutFooter, truncated: true };
    }

    for (let visibleCount = simulationLines.length - 1; visibleCount >= 0; visibleCount -= 1) {
      const hiddenCount = simulationLines.length - visibleCount;
      const candidateLines = [
        ...headerLines,
        ...simulationLines.slice(0, visibleCount)
      ];

      if (hiddenCount > 0) {
        candidateLines.push(`+${hiddenCount} parcela(s) nao exibida(s) por limite do Instagram.`);
      }

      const candidateText = candidateLines.join('\n');
      if (candidateText.length <= INSTAGRAM_DIRECT_MAX_CHARACTERS) {
        return { text: candidateText, truncated: true };
      }
    }

    return {
      text: [
        'Simulacao de parcelamento',
        `${profileLabel} | Valor: ${formatCurrency(value)}`,
        'Resumo reduzido para caber no Direct.'
      ].join('\n'),
      truncated: true
    };
  };

  const copyWithFallback = (text: string): boolean => {
    const tempInput = document.createElement('textarea');
    tempInput.value = text;
    tempInput.setAttribute('readonly', 'true');
    tempInput.style.position = 'fixed';
    tempInput.style.opacity = '0';
    document.body.appendChild(tempInput);
    tempInput.focus();
    tempInput.select();
    const didCopy = document.execCommand('copy');
    document.body.removeChild(tempInput);
    return didCopy;
  };

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    if (!navigator.clipboard?.writeText) return copyWithFallback(text);
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      // A Clipboard API pode ser negada (permissão, contexto inseguro, foco): tenta o caminho antigo.
      console.error('Erro ao copiar simulação:', error);
      return copyWithFallback(text);
    }
  };

  const validateShare = (): SimulationResult[] | null => {
    if (!hasValidAmount) {
      toast.info('Informe um valor para gerar a simulação.');
      return null;
    }

    const simulationItems = getSimulationItemsForSharing();
    if (shareMode === 'SELECTED' && simulationItems.length === 0) {
      toast.info('Selecione ao menos uma parcela para enviar.');
      return null;
    }

    return simulationItems;
  };

  const handleCopySimulationText = async (): Promise<void> => {
    const simulationItems = validateShare();
    if (!simulationItems) return;

    const copied = await copyTextToClipboard(buildWhatsAppSimulationText(simulationItems));

    if (copied) {
      toast.success(
        shareMode === 'ALL'
          ? 'Simulação completa copiada para a área de transferência.'
          : 'Parcelas selecionadas copiadas para a área de transferência.'
      );
      return;
    }

    toast.error('Não foi possível copiar a simulação.');
  };

  const handleCopyInstagramText = async (): Promise<void> => {
    const simulationItems = validateShare();
    if (!simulationItems) return;

    const { text: instagramText, truncated } = buildInstagramSimulationText(simulationItems);
    const copied = await copyTextToClipboard(instagramText);

    if (copied) {
      toast.info(
        truncated
          ? 'Texto para Instagram copiado em versão resumida para caber no limite.'
          : 'Texto formatado para Instagram copiado.'
      );
      return;
    }

    toast.error('Não foi possível copiar o texto para Instagram.');
  };

  const handleShareOnWhatsApp = async (): Promise<void> => {
    const simulationItems = validateShare();
    if (!simulationItems) return;

    const simulationText = buildWhatsAppSimulationText(simulationItems);
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(simulationText)}`;
    const shareWindow = window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    if (!shareWindow) {
      window.location.href = whatsappUrl;
    }

    const copied = await copyTextToClipboard(simulationText);
    toast.info(copied ? 'WhatsApp aberto e simulação copiada.' : 'WhatsApp aberto, mas não foi possível copiar automaticamente.');
  };

  const setRateAt = (kind: CalculatorProfile, index: number, toValue: (current: string) => string) => {
    setRateInputs((current) => ({
      ...current,
      [kind]: current[kind].map((rate, rateIndex) => (rateIndex === index ? toValue(rate) : rate))
    }));
  };

  const configLabel = getCalculatorProfile(configProfile).label;
  const rateFieldLabel = (index: number) =>
    configProfile === 'DEBIT' ? 'Taxa Débito' : `Taxa ${configLabel} ${index + 1}x`;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-white">
            <CalcIcon className="text-brand-500" /> Calculadora de Taxas
          </h1>
          <p className="text-sm text-gray-500 dark:text-surface-dark-500">Simule o valor final do parcelamento.</p>
        </div>
        <button
          type="button"
          onClick={openConfig}
          className="ios-button-secondary inline-flex min-h-11 items-center justify-center gap-2 self-start sm:self-auto"
        >
          <Settings size={18} />
          Configurar taxas
        </button>
      </div>

      <div className="rounded-ios-2xl border border-gray-100 bg-white p-4 shadow-ios-sm dark:border-surface-dark-200 dark:bg-surface-dark-100 sm:p-6">
        <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <label htmlFor="calculator-amount" className="mb-2 block text-sm font-medium text-gray-700 dark:text-surface-dark-700">
              Valor da Venda (Quero Receber)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-gray-400">R$</span>
              <input
                id="calculator-amount"
                type="text"
                autoFocus
                inputMode="decimal"
                className="min-h-12 w-full rounded-ios-lg border-2 border-brand-100 bg-white py-3 pl-10 pr-4 text-xl font-bold text-gray-800 outline-none transition-all placeholder-gray-300 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 dark:border-surface-dark-300 dark:bg-surface-dark-50 dark:text-white sm:text-2xl tabular-nums"
                placeholder="0,00"
                value={amount}
                onChange={(event) => setAmount(maskDecimalInput(event.target.value, { maxDecimals: 2 }))}
              />
            </div>
          </div>

          <div>
            <p id="calculator-profile-label" className="mb-2 block text-sm font-medium text-gray-700 dark:text-surface-dark-700">Forma de pagamento</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-labelledby="calculator-profile-label">
              {CALCULATOR_PROFILES.map((config) => (
                <button
                  key={config.id}
                  type="button"
                  aria-pressed={profile === config.id}
                  onClick={() => changeProfile(config.id)}
                  className={profileButtonClass(profile === config.id, config.activeClassName)}
                >
                  {config.id === 'LINK' ? <Link2 size={18} /> : <CreditCard size={18} />} {config.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-900/25 dark:text-brand-300">
            Simulação instantânea
          </div>
        </div>

        <div className="rounded-ios-2xl border border-gray-200 bg-gray-50/60 p-2.5 dark:border-surface-dark-200 dark:bg-surface-dark-50 sm:p-3">
          <div className="mb-3 space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-2 gap-1 rounded-ios-lg border border-gray-200 bg-white p-1 dark:border-surface-dark-300 dark:bg-surface-dark-100">
                <button
                  type="button"
                  onClick={() => setShareMode('ALL')}
                  className={`min-h-11 rounded-ios px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
                    shareMode === 'ALL' ? 'bg-brand-500 text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-surface-dark-600 dark:hover:bg-surface-dark-200'
                  }`}
                >
                  Todas as parcelas
                </button>
                <button
                  type="button"
                  onClick={() => setShareMode('SELECTED')}
                  className={`min-h-11 rounded-ios px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
                    shareMode === 'SELECTED' ? 'bg-brand-500 text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-surface-dark-600 dark:hover:bg-surface-dark-200'
                  }`}
                >
                  Parcelas selecionadas
                </button>
              </div>
              {shareMode === 'SELECTED' && (
                <button
                  type="button"
                  onClick={toggleAllInstallmentsSelection}
                  className="inline-flex min-h-11 items-center justify-center rounded-ios-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-100 dark:border-surface-dark-300 dark:bg-surface-dark-100 dark:text-surface-dark-700 sm:text-sm"
                >
                  {selectedInstallments.length === simulations.length ? 'Limpar seleção' : 'Selecionar todas'}
                </button>
              )}
            </div>
            {shareMode === 'SELECTED' && (
              <p className="px-1 text-xs font-medium text-gray-500 dark:text-surface-dark-500">
                {plural(selectedInstallments.length, 'parcela selecionada', 'parcelas selecionadas')}
              </p>
            )}
          </div>

          <div className="mb-2 px-1 text-xs font-bold uppercase text-gray-500 dark:text-surface-dark-500 sm:text-xs">
            {shareMode === 'ALL' ? 'Todas as parcelas' : 'Parcelas selecionáveis para envio'}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-6">
            {simulations.map((item) => {
              const isSelected = selectedInstallments.includes(item.installments);

              return (
                <div
                  key={item.installments}
                  className={`rounded-ios-lg border bg-white p-2.5 shadow-ios-sm transition-colors dark:bg-surface-dark-100 sm:p-3 ${
                    isSelected ? 'border-brand-400 ring-1 ring-brand-200 dark:ring-brand-900/50' : 'border-brand-100 dark:border-surface-dark-300'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <span className="inline-flex items-center justify-center rounded-full bg-brand-100 px-2 py-0.5 text-xs font-black text-brand-700 dark:bg-brand-900/25 dark:text-brand-300 sm:text-xs">
                      {simulationLabel(profile, item.installments)}
                    </span>
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 pl-2 text-xs font-bold text-gray-600 dark:text-surface-dark-500">
                      <input
                        type="checkbox"
                        className="h-5 w-5 rounded border-gray-400 text-brand-600 focus:ring-brand-500"
                        checked={isSelected}
                        onChange={() => toggleInstallmentSelection(item.installments)}
                      />
                      Selecionar
                    </label>
                  </div>
                  <div>
                    <span className="block text-xs font-bold uppercase text-gray-400 dark:text-surface-dark-400">{isDebit ? 'À vista' : 'Parcela'}</span>
                    <span className="block text-xs font-black text-gray-800 dark:text-white sm:text-sm">
                      {formatCurrency(item.installmentValue)}
                    </span>
                  </div>
                  <div className="mt-1 border-t border-gray-100 pt-1 dark:border-surface-dark-200">
                    <span className="block text-xs font-bold uppercase text-gray-400 dark:text-surface-dark-400">Total</span>
                    <span className="block text-xs font-black text-gray-900 dark:text-white sm:text-sm">
                      {formatCurrency(item.total)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {/* Enviar vem depois do resultado: primeiro a pessoa vê as parcelas, depois compartilha. */}
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => void handleShareOnWhatsApp()}
              className="ios-button-primary inline-flex min-h-12 items-center justify-center gap-2"
            >
              <MessageCircle size={16} />
              Compartilhar
            </button>
            <button
              type="button"
              onClick={() => void handleCopySimulationText()}
              className="ios-button-secondary inline-flex min-h-12 items-center justify-center gap-2"
            >
              <Copy size={16} />
              Copiar texto
            </button>
            <button
              type="button"
              onClick={() => void handleCopyInstagramText()}
              className="ios-button-secondary inline-flex min-h-12 items-center justify-center gap-2"
            >
              <Instagram size={16} />
              Copiar instagram
            </button>
          </div>
        </div>
      </div>

      {showConfig && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pt-[var(--overlay-top-gap)] backdrop-blur-sm overflow-y-auto overflow-x-hidden">
          <div className="flex max-h-[calc(100dvh-var(--overlay-top-gap)-1rem)] w-full max-w-2xl min-w-0 flex-col overflow-hidden rounded-ios-xl bg-white shadow-ios26-lg dark:bg-surface-dark-100">
            <div className="flex items-center justify-between border-b border-gray-100 p-4 dark:border-surface-dark-200 sm:p-6">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Configurar Taxas da Maquininha</h2>
              <button
                type="button"
                onClick={closeConfig}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-ios text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-surface-dark-200"
                aria-label="Fechar configuração de taxas"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6 min-w-0 max-w-full">
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3" role="tablist" aria-label="Forma de pagamento das taxas">
                {CALCULATOR_PROFILES.map((config) => (
                  <button
                    key={config.id}
                    type="button"
                    role="tab"
                    aria-selected={configProfile === config.id}
                    onClick={() => setConfigProfile(config.id)}
                    className={profileButtonClass(configProfile === config.id, config.activeClassName)}
                  >
                    {config.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                {rateInputs[configProfile].map((rate, idx) => (
                  <div key={`${configProfile}-${idx}`} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-xs font-bold text-gray-500 dark:text-surface-dark-500">
                      {simulationLabel(configProfile, idx + 1)}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="min-h-11 w-full min-w-0 rounded-ios border border-gray-200 bg-white px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-brand-500 dark:border-surface-dark-300 dark:bg-surface-dark-50 dark:text-white tabular-nums"
                      value={rate}
                      placeholder="0,00"
                      onFocus={(event) => event.target.select()}
                      onChange={(event) => setRateAt(configProfile, idx, () => maskDecimalInput(event.target.value, { maxDecimals: 2, max: 99.99 }))}
                      onBlur={() => setRateAt(configProfile, idx, (current) => (current.trim() ? formatDecimalBRL(parseDecimalBRL(current)) : '0,00'))}
                      aria-label={rateFieldLabel(idx)}
                    />
                    <span className="text-xs text-gray-400">%</span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-gray-500 dark:text-surface-dark-500">
                Estas taxas valem só para a calculadora neste aparelho. As taxas da venda ficam em Configurações › Taxas de cartão.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-gray-200 p-4 dark:border-surface-dark-200 sm:flex-row sm:justify-end sm:gap-3 sm:p-6">
              <button
                type="button"
                onClick={closeConfig}
                className="inline-flex min-h-11 items-center justify-center rounded-ios-lg px-4 py-2 text-gray-600 transition-colors hover:bg-gray-100 dark:text-surface-dark-600 dark:hover:bg-surface-dark-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={saveRates}
                className="inline-flex min-h-11 items-center justify-center rounded-ios-lg bg-brand-500 px-6 py-2 font-bold text-white transition-colors hover:bg-brand-600"
              >
                Salvar Alterações
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Calculator;
