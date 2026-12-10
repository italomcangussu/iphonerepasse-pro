import {
  DEFAULT_DEBIT_RATE,
  DEFAULT_LINK_RATES,
  DEFAULT_OTHER_RATES,
  DEFAULT_VISA_MASTER_RATES
} from '../../utils/cardFees';
import { parseDecimalBRL } from '../../utils/inputMasks';

export type CalculatorProfile = 'STD' | 'PREM' | 'AMEX' | 'LINK' | 'DEBIT';

export interface CalculatorProfileConfig {
  id: CalculatorProfile;
  label: string;
  /** Chave das taxas no localStorage do aparelho. */
  storageKey: string;
  defaultRates: number[];
  /** Classes do botão quando a opção está escolhida. */
  activeClassName: string;
}

export const CALCULATOR_PROFILES: CalculatorProfileConfig[] = [
  {
    id: 'STD',
    label: 'Visa / Master',
    storageKey: 'calc_rates_std',
    defaultRates: DEFAULT_VISA_MASTER_RATES,
    activeClassName: 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
  },
  {
    id: 'PREM',
    label: 'Elo / Hiper',
    storageKey: 'calc_rates_prem',
    defaultRates: DEFAULT_OTHER_RATES,
    activeClassName: 'border-orange-500 bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-300'
  },
  {
    // A Amex começa com a tabela de "outras bandeiras"; a loja ajusta em Configurar taxas.
    id: 'AMEX',
    label: 'Amex',
    storageKey: 'calc_rates_amex',
    defaultRates: DEFAULT_OTHER_RATES,
    activeClassName: 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-300'
  },
  {
    id: 'LINK',
    label: 'Link de pagamento',
    storageKey: 'calc_rates_link',
    defaultRates: DEFAULT_LINK_RATES,
    activeClassName: 'border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/30 dark:text-purple-300'
  },
  {
    id: 'DEBIT',
    label: 'Débito',
    storageKey: 'calc_rates_debit',
    defaultRates: [DEFAULT_DEBIT_RATE],
    activeClassName: 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
  }
];

export const getCalculatorProfile = (id: CalculatorProfile): CalculatorProfileConfig =>
  CALCULATOR_PROFILES.find((profile) => profile.id === id) ?? CALCULATOR_PROFILES[0];

export interface SimulationResult {
  installments: number;
  installmentValue: number;
  total: number;
}

/** "3x" no crédito e no link; no débito a única linha é o pagamento à vista. */
export const simulationLabel = (profile: CalculatorProfile, installments: number): string =>
  profile === 'DEBIT' ? 'Débito' : `${installments}x`;

/** Quanto cobrar do cliente em cada parcela para a loja receber `netAmount` (taxas em texto pt-BR). */
export const simulateInstallments = (netAmount: number, rates: string[]): SimulationResult[] =>
  rates.map((rawRate, index) => {
    const installments = index + 1;
    const receiveFactor = 1 - Math.max(0, parseDecimalBRL(rawRate)) / 100;
    if (netAmount <= 0 || receiveFactor <= 0) return { installments, installmentValue: 0, total: 0 };

    const total = netAmount / receiveFactor;
    return { installments, installmentValue: total / installments, total };
  });

type RateStorage = Pick<Storage, 'getItem'>;

export const readStoredRates = (storage: RateStorage | null, key: string, fallback: number[]): number[] => {
  if (!storage) return fallback;

  try {
    const saved = storage.getItem(key);
    if (!saved) return fallback;

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed) || parsed.length !== fallback.length) return fallback;

    return parsed.map((value, index) => (Number.isFinite(Number(value)) ? Number(value) : fallback[index]));
  } catch {
    return fallback;
  }
};
