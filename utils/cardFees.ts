import type { CardBrand, CardFeeSettings } from '../types';

export const CARD_INSTALLMENTS_MAX = 18;
export const LINK_INSTALLMENTS_MAX = 12;

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export const DEFAULT_VISA_MASTER_RATES = [
  2.99, 4.09, 4.78, 5.47, 6.14, 6.81, 7.67, 8.33, 8.98, 9.63, 10.26, 10.9, 12.32, 12.94, 13.56, 14.17, 14.77, 15.37
];

export const DEFAULT_OTHER_RATES = [
  3.99, 5.3, 5.99, 6.68, 7.35, 8.02, 9.47, 10.13, 10.78, 11.43, 12.06, 12.7, 13.32, 13.94, 14.56, 15.17, 15.77, 16.37
];

export const DEFAULT_LINK_RATES = [
  4.2, 6.09, 7.01, 7.91, 8.8, 9.67, 12.59, 13.42, 14.25, 15.06, 15.87, 16.66
];

export const DEFAULT_DEBIT_RATE = 1.87;

export const CARD_BRANDS: CardBrand[] = ['visa_master', 'outras', 'link'];

const CARD_BRAND_LABELS: Record<CardBrand, string> = {
  visa_master: 'Visa / Master',
  outras: 'Elo, Amex e outras',
  link: 'Link de pagamento'
};

export const getCardBrandLabel = (brand: CardBrand | null | undefined): string =>
  CARD_BRAND_LABELS[brand || 'visa_master'] ?? CARD_BRAND_LABELS.visa_master;

/** Até quantas vezes a bandeira parcela: o link de pagamento vai só até 12x. */
export const getCardInstallmentsMax = (brand: CardBrand): number =>
  brand === 'link' ? LINK_INSTALLMENTS_MAX : CARD_INSTALLMENTS_MAX;

export const DEFAULT_CARD_FEE_SETTINGS: CardFeeSettings = {
  visaMasterRates: DEFAULT_VISA_MASTER_RATES,
  otherRates: DEFAULT_OTHER_RATES,
  linkRates: DEFAULT_LINK_RATES,
  debitRate: DEFAULT_DEBIT_RATE
};

const ensureRates = (input: unknown, fallback: number[]) => {
  if (!Array.isArray(input)) return [...fallback];

  return fallback.map((fallbackRate, index) => {
    const parsed = Number(input[index]);
    const isValid = input[index] !== null && input[index] !== undefined && Number.isFinite(parsed) && parsed >= 0 && parsed < 100;
    return isValid ? roundMoney(parsed) : fallbackRate;
  });
};

export const normalizeCardFeeSettings = (input?: Partial<CardFeeSettings> | null): CardFeeSettings => ({
  visaMasterRates: ensureRates(input?.visaMasterRates, DEFAULT_VISA_MASTER_RATES),
  otherRates: ensureRates(input?.otherRates, DEFAULT_OTHER_RATES),
  linkRates: ensureRates(input?.linkRates, DEFAULT_LINK_RATES),
  debitRate: (() => {
    const parsed = Number(input?.debitRate);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed >= 100) return DEFAULT_DEBIT_RATE;
    return roundMoney(parsed);
  })()
});

/** Linha de `card_fee_settings` (snake_case) → configuração normalizada. */
export const cardFeeSettingsFromRow = (row: {
  visa_master_rates?: unknown;
  other_rates?: unknown;
  link_rates?: unknown;
  debit_rate?: unknown;
}): CardFeeSettings =>
  normalizeCardFeeSettings({
    visaMasterRates: row.visa_master_rates as number[],
    otherRates: row.other_rates as number[],
    linkRates: row.link_rates as number[],
    debitRate: row.debit_rate as number
  });

const ratesOfBrand = (settings: CardFeeSettings, brand: CardBrand): number[] => {
  if (brand === 'link') return settings.linkRates;
  return brand === 'visa_master' ? settings.visaMasterRates : settings.otherRates;
};

export const getCardRate = (settings: CardFeeSettings, brand: CardBrand, installments: number) => {
  const safeInstallments = Math.min(getCardInstallmentsMax(brand), Math.max(1, Math.trunc(installments)));
  return Number(ratesOfBrand(settings, brand)[safeInstallments - 1] || 0);
};

export interface CardChargeBreakdown {
  netAmount: number;
  customerAmount: number;
  feeAmount: number;
  feeRate: number;
  installments: number;
  installmentAmount: number;
}

export const calculateCardCharge = (netAmount: number, feeRate: number, installments: number): CardChargeBreakdown => {
  const safeNet = roundMoney(Math.max(0, Number(netAmount) || 0));
  const safeRate = Math.max(0, Math.min(99.99, Number(feeRate) || 0));
  const safeInstallments = Math.min(CARD_INSTALLMENTS_MAX, Math.max(1, Math.trunc(installments)));

  const customerAmount = safeRate === 0
    ? safeNet
    : roundMoney(safeNet / (1 - safeRate / 100));
  const feeAmount = roundMoney(customerAmount - safeNet);
  const installmentAmount = roundMoney(customerAmount / safeInstallments);

  return {
    netAmount: safeNet,
    customerAmount,
    feeAmount,
    feeRate: roundMoney(safeRate),
    installments: safeInstallments,
    installmentAmount
  };
};
