import { describe, expect, it } from 'vitest';
import { parseReservationTradeInItems, reservationTradeInFromSimulation, reservationTradeInItems } from './reservationTradeIn';

const normalizeSpaces = (text?: string) => text?.replace(/\s/g, ' ');

describe('reservationTradeInFromSimulation', () => {
  it('não cria troca quando a simulação não tem aparelho', () => {
    expect(reservationTradeInFromSimulation([])).toBeNull();
  });

  it('usa descrição e valor do aparelho único', () => {
    expect(reservationTradeInFromSimulation([{ label: 'iPhone 11 64GB', receivedValue: 2400 }]))
      .toEqual({ description: 'iPhone 11 64GB', value: 2400, items: [{ model: 'iPhone 11 64GB', value: 2400 }] });
  });

  it('guarda modelo, capacidade, cor e ajustes do aparelho simulado', () => {
    expect(reservationTradeInFromSimulation([{
      label: 'iPhone 11 64GB Preto',
      model: 'iPhone 11',
      capacity: '64GB',
      color: 'Preto',
      receivedValue: 2400,
      appliedAdjustments: [{ label: 'Tela trocada', amountDelta: -200 }],
    }])).toEqual({
      description: 'iPhone 11 64GB Preto',
      value: 2400,
      items: [{ model: 'iPhone 11', capacity: '64GB', color: 'Preto', value: 2400, adjustments: [{ label: 'Tela trocada', amount: -200 }] }],
    });
  });

  it('preserva descrição e valor de cada aparelho e soma o total sem erro de centavos', () => {
    const tradeIn = reservationTradeInFromSimulation([
      { label: 'iPhone 11 64GB', receivedValue: 1000.1 },
      { label: 'iPhone XR 64GB', receivedValue: 800.2 },
    ]);

    expect(normalizeSpaces(tradeIn?.description)).toBe('iPhone 11 64GB (R$ 1.000,10) + iPhone XR 64GB (R$ 800,20)');
    expect(tradeIn?.value).toBe(1800.3);
    expect(tradeIn?.items).toHaveLength(2);
  });
});

describe('reservationTradeInItems', () => {
  it('reserva antiga vira um aparelho com a descrição e o valor', () => {
    expect(reservationTradeInItems({ description: 'iPhone 11 64GB', value: 1200 })).toEqual([{ model: 'iPhone 11 64GB', value: 1200 }]);
  });

  it('reserva sem troca não tem aparelhos e itens corrompidos são ignorados', () => {
    expect(reservationTradeInItems(null)).toEqual([]);
    expect(parseReservationTradeInItems([null, 'x', { value: 10 }, { model: 'iPhone XR', value: '10.5' }]))
      .toEqual([{ model: 'iPhone XR', value: 10.5 }]);
  });
});
