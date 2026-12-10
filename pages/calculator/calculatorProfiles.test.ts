import { describe, expect, it } from 'vitest';
import {
  CALCULATOR_PROFILES,
  getCalculatorProfile,
  readStoredRates,
  simulateInstallments,
  simulationLabel
} from './calculatorProfiles';

describe('calculatorProfiles', () => {
  it('oferece Visa/Master, Elo/Hiper, Amex, Link de pagamento e Débito', () => {
    expect(CALCULATOR_PROFILES.map((profile) => profile.label)).toEqual([
      'Visa / Master', 'Elo / Hiper', 'Amex', 'Link de pagamento', 'Débito'
    ]);
  });

  it('link de pagamento vai até 12x com as taxas informadas pela loja', () => {
    const link = getCalculatorProfile('LINK');
    expect(link.defaultRates).toEqual([4.2, 6.09, 7.01, 7.91, 8.8, 9.67, 12.59, 13.42, 14.25, 15.06, 15.87, 16.66]);
  });

  it('débito tem uma taxa só e aparece como "Débito", não como "1x"', () => {
    expect(getCalculatorProfile('DEBIT').defaultRates).toHaveLength(1);
    expect(simulationLabel('DEBIT', 1)).toBe('Débito');
    expect(simulationLabel('AMEX', 3)).toBe('3x');
  });

  it('calcula quanto cobrar para a loja receber o valor líquido', () => {
    const [oneTime, twice] = simulateInstallments(1000, ['4,20', '6,09']);
    expect(oneTime.total).toBeCloseTo(1043.84, 2);
    expect(twice.installmentValue).toBeCloseTo(532.42, 2);
  });

  it('sem valor ou com taxa de 100% não simula', () => {
    expect(simulateInstallments(0, ['4,20'])[0].total).toBe(0);
    expect(simulateInstallments(1000, ['100,00'])[0].total).toBe(0);
  });

  it('usa as taxas salvas no aparelho e cai no padrão quando o salvo não serve', () => {
    const storage = (value: string | null) => ({ getItem: () => value });
    expect(readStoredRates(storage('[2.5]'), 'k', [1.87])).toEqual([2.5]);
    expect(readStoredRates(storage('[1,2]'), 'k', [1.87])).toEqual([1.87]);
    expect(readStoredRates(storage('quebrado'), 'k', [1.87])).toEqual([1.87]);
    expect(readStoredRates(null, 'k', [1.87])).toEqual([1.87]);
  });
});
