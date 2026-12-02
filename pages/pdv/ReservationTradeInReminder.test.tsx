import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StockItem } from '../../types';
import { ReservationTradeInReminder } from './ReservationTradeInReminder';

const reservedItem = (status: string, tradeIn: unknown) => ({ id: 'stk-1', reservation: { status, tradeIn } }) as unknown as StockItem;
const tradeIn = { description: 'iPhone 11 64GB', value: 2400 };

describe('ReservationTradeInReminder', () => {
  it('some quando não há troca combinada ou a reserva não está ativa', () => {
    const { container } = render(
      <ReservationTradeInReminder
        cartItems={[reservedItem('active', null), reservedItem('released', tradeIn)]}
        hasRegisteredTradeIn={false}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('depois de cadastrada a troca, pede conferência em vez de sugerir outra', () => {
    render(<ReservationTradeInReminder cartItems={[reservedItem('active', tradeIn)]} hasRegisteredTradeIn />);
    expect(screen.getByRole('note')).toHaveTextContent('Só ela é descontada da venda');
    expect(screen.getByRole('note')).not.toHaveTextContent('Ainda não foi descontada');
  });
});
