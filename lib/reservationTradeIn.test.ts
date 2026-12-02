import { describe, expect, it } from 'vitest';
import { reservationTradeInFromSimulation } from './reservationTradeIn';

const normalizeSpaces = (text?: string) => text?.replace(/\s/g, ' ');

describe('reservationTradeInFromSimulation', () => {
  it('não cria troca quando a simulação não tem aparelho', () => {
    expect(reservationTradeInFromSimulation([])).toBeNull();
  });

  it('usa descrição e valor do aparelho único', () => {
    expect(reservationTradeInFromSimulation([{ label: 'iPhone 11 64GB', receivedValue: 2400 }]))
      .toEqual({ description: 'iPhone 11 64GB', value: 2400 });
  });

  it('preserva descrição e valor de cada aparelho e soma o total sem erro de centavos', () => {
    const tradeIn = reservationTradeInFromSimulation([
      { label: 'iPhone 11 64GB', receivedValue: 1000.1 },
      { label: 'iPhone XR 64GB', receivedValue: 800.2 },
    ]);

    expect(normalizeSpaces(tradeIn?.description)).toBe('iPhone 11 64GB (R$ 1.000,10) + iPhone XR 64GB (R$ 800,20)');
    expect(tradeIn?.value).toBe(1800.3);
  });
});
