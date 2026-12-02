import { describe, expect, it } from 'vitest';
import { Condition, StockStatus, type StockReservation } from '../../types';
import { PDV_DRAFT_KEY, readPdvDraft, releaseReservationFromPdvDraft, writePdvDraft } from './pdvDraft';
import { buildReservationTradeIns, keepActiveReservationTradeIns, tradeInFormPrefill, upsertTradeIn } from './reservationTradeIns';

const reservation = (tradeIn: StockReservation['tradeIn']) => ({ id: 'res-1', status: 'active', tradeIn }) as StockReservation;

describe('buildReservationTradeIns', () => {
  it('leva cada aparelho com valor e ajustes, pendente de completar', () => {
    const [first, second] = buildReservationTradeIns(reservation({
      description: 'resumo', value: 2400,
      items: [
        { model: 'iPhone 11', capacity: '64GB', color: 'Preto', value: 1400, adjustments: [{ label: 'Tela', amount: -200 }] },
        { model: 'iPad Air', value: 1000 }
      ]
    }), 'store-1');
    expect(first).toMatchObject({
      model: 'iPhone 11', capacity: '64 GB', color: 'Preto', purchasePrice: 1400, imei: '', storeId: 'store-1',
      condition: Condition.USED, status: StockStatus.PREPARATION, reservationTradeIn: { reservationId: 'res-1', pending: true }
    });
    expect(first.observations).toMatch(/Tela \(− R\$\s200,00\)/);
    expect(second).toMatchObject({ type: 'iPad', capacity: '', purchasePrice: 1000 });
    expect(first.id).not.toBe(second.id);
  });

  it('separa a troca digitada da reserva antiga em modelo, capacidade e cor', () => {
    expect(buildReservationTradeIns(reservation({ description: 'iPhone 11 64GB Preto', value: 1200 }), 'store-1')[0])
      .toMatchObject({ model: 'iPhone 11', capacity: '64 GB', color: 'Preto', purchasePrice: 1200 });
  });

  it('sem troca ou sem reserva não leva nada', () => {
    expect(buildReservationTradeIns(reservation(null), 'store-1')).toEqual([]);
    expect(buildReservationTradeIns(null, 'store-1')).toEqual([]);
  });
});

it('completar mantém o vínculo, não duplica e não apaga a capacidade padrão do formulário', () => {
  const [pending] = buildReservationTradeIns(reservation({ description: 'iPhone XR', value: 900 }), 'store-1');
  expect(tradeInFormPrefill(pending)).not.toHaveProperty('capacity');
  expect(tradeInFormPrefill(pending)).not.toHaveProperty('reservationTradeIn');
  const done = upsertTradeIn([pending], { ...pending, imei: '123' });
  expect(done).toHaveLength(1);
  expect(done[0].reservationTradeIn).toEqual({ reservationId: 'res-1', pending: false });
  expect(keepActiveReservationTradeIns(done, [])).toEqual([]);
});

it('cancelar a reserva tira as trocas dela do rascunho do PDV', () => {
  localStorage.removeItem(PDV_DRAFT_KEY);
  writePdvDraft(localStorage, {
    cartItemIds: ['stk-1', 'stk-2'],
    draftTradeIns: buildReservationTradeIns(reservation({ description: 'iPhone XR', value: 900 }), 'store-1')
  });
  releaseReservationFromPdvDraft(localStorage, { stockItemId: 'stk-1', reservationId: 'res-1' });
  expect(readPdvDraft(localStorage)).toMatchObject({ cartItemIds: ['stk-2'], draftTradeIns: [] });
});
