import { describe, expect, it } from 'vitest';
import {
  CARD_INSTALLMENTS_MAX,
  DEFAULT_CARD_FEE_SETTINGS,
  calculateCardCharge,
  cardFeeSettingsFromRow,
  getCardInstallmentsMax,
  getCardRate,
  normalizeCardFeeSettings
} from './cardFees';

describe('card fee helpers', () => {
  it('calculates customer amount from net amount and fee', () => {
    const charge = calculateCardCharge(1000, 4.09, 2);

    expect(charge.netAmount).toBe(1000);
    expect(charge.customerAmount).toBe(1042.64);
    expect(charge.feeAmount).toBe(42.64);
    expect(charge.installmentAmount).toBe(521.32);
  });

  it('returns expected rate by brand/installments', () => {
    expect(getCardRate(DEFAULT_CARD_FEE_SETTINGS, 'visa_master', 1)).toBe(2.99);
    expect(getCardRate(DEFAULT_CARD_FEE_SETTINGS, 'outras', 18)).toBe(16.37);
  });

  it('normalizes malformed settings', () => {
    const settings = normalizeCardFeeSettings({
      visaMasterRates: [1, 2, -5, 101] as number[],
      otherRates: [] as number[],
      debitRate: -3
    });

    expect(settings.visaMasterRates).toHaveLength(CARD_INSTALLMENTS_MAX);
    expect(settings.otherRates).toHaveLength(CARD_INSTALLMENTS_MAX);
    expect(settings.visaMasterRates[0]).toBe(1);
    expect(settings.visaMasterRates[1]).toBe(2);
    expect(settings.visaMasterRates[2]).toBe(DEFAULT_CARD_FEE_SETTINGS.visaMasterRates[2]);
    expect(settings.visaMasterRates[3]).toBe(DEFAULT_CARD_FEE_SETTINGS.visaMasterRates[3]);
    expect(settings.debitRate).toBe(DEFAULT_CARD_FEE_SETTINGS.debitRate);
  });

  it('normalizes debit card fee independently from credit installments', () => {
    const settings = normalizeCardFeeSettings({
      visaMasterRates: DEFAULT_CARD_FEE_SETTINGS.visaMasterRates,
      otherRates: DEFAULT_CARD_FEE_SETTINGS.otherRates,
      debitRate: 1.87
    });

    const charge = calculateCardCharge(1000, settings.debitRate, 1);

    expect(settings.debitRate).toBe(1.87);
    expect(charge.netAmount).toBe(1000);
    expect(charge.customerAmount).toBe(1019.06);
    expect(charge.feeAmount).toBe(19.06);
  });

  it('link de pagamento tem tabela própria de 1x a 12x', () => {
    expect(DEFAULT_CARD_FEE_SETTINGS.linkRates).toEqual([4.2, 6.09, 7.01, 7.91, 8.8, 9.67, 12.59, 13.42, 14.25, 15.06, 15.87, 16.66]);
    expect(getCardRate(DEFAULT_CARD_FEE_SETTINGS, 'link', 1)).toBe(4.2);
    expect(getCardRate(DEFAULT_CARD_FEE_SETTINGS, 'link', 7)).toBe(12.59);
    expect(getCardInstallmentsMax('link')).toBe(12);
    expect(getCardInstallmentsMax('visa_master')).toBe(18);
  });

  it('parcela acima de 12x no link usa a taxa de 12x', () => {
    expect(getCardRate(DEFAULT_CARD_FEE_SETTINGS, 'link', 18)).toBe(16.66);
  });

  it('linha do banco sem link_rates (antes da migration) cai nas taxas padrão do link', () => {
    const settings = cardFeeSettingsFromRow({ visa_master_rates: [1], other_rates: null, debit_rate: 2 });
    expect(settings.linkRates).toEqual(DEFAULT_CARD_FEE_SETTINGS.linkRates);
    expect(settings.visaMasterRates[0]).toBe(1);
    expect(settings.visaMasterRates).toHaveLength(18);
    expect(settings.debitRate).toBe(2);
  });
});
