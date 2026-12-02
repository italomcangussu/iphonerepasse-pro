import type { ReservationTradeIn } from '../types';
import { formatCurrencyBRL } from '../utils/inputMasks';

/** Um aparelho de troca da simulação, já com o valor final combinado. */
export type SimulatedTradeIn = { label: string; receivedValue: number };

const describeWithValue = ({ label, receivedValue }: SimulatedTradeIn) => `${label} (${formatCurrencyBRL(receivedValue)})`;

/**
 * A reserva guarda uma troca só. Com vários aparelhos, a descrição leva cada um
 * com o próprio valor e o valor da troca é a soma deles.
 */
export const reservationTradeInFromSimulation = (tradeIns: SimulatedTradeIn[]): ReservationTradeIn | null => {
  if (tradeIns.length === 0) return null;
  const totalInCents = tradeIns.reduce((total, tradeIn) => total + Math.round(tradeIn.receivedValue * 100), 0);
  return {
    description: tradeIns.length === 1 ? tradeIns[0].label : tradeIns.map(describeWithValue).join(' + '),
    value: totalInCents / 100,
  };
};
