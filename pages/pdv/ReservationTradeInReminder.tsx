import { Repeat } from 'lucide-react';
import type { ReservationTradeIn, StockItem } from '../../types';
import { formatCurrencyBRL } from '../../utils/inputMasks';

interface ReservationTradeInReminderProps {
  cartItems: StockItem[];
  /** Já há aparelho de troca na venda: o combinado vira conferência, não pendência. */
  hasRegisteredTradeIn: boolean;
}

const describeTradeIn = ({ description, value }: ReservationTradeIn) =>
  value > 0 ? `${description} · ${formatCurrencyBRL(value)}` : description;

/**
 * Lembra a troca combinada na reserva. Só informa: o desconto e o aparelho no
 * estoque nascem quando o vendedor cadastra a troca em "Adicionar".
 */
export const ReservationTradeInReminder = ({ cartItems, hasRegisteredTradeIn }: ReservationTradeInReminderProps) => {
  const agreedTradeIns = cartItems.flatMap(({ id, reservation }) =>
    reservation?.status === 'active' && reservation.tradeIn ? [{ stockItemId: id, tradeIn: reservation.tradeIn }] : []
  );
  if (agreedTradeIns.length === 0) return null;

  return (
    <div
      role="note"
      aria-label="Troca combinada na reserva"
      className="mb-3 flex items-start gap-2.5 rounded-ios-lg border app-border app-surface-soft p-3"
    >
      <Repeat size={18} className="mt-0.5 shrink-0 text-brand-500" aria-hidden="true" />
      <div className="min-w-0 text-sm">
        <p className="font-semibold app-text-primary">Troca combinada na reserva</p>
        {agreedTradeIns.map(({ stockItemId, tradeIn }) => (
          <p key={stockItemId} className="break-words app-text-primary">{describeTradeIn(tradeIn)}</p>
        ))}
        <p className="mt-1 app-text-secondary">
          {hasRegisteredTradeIn
            ? 'Confira com a troca adicionada abaixo. Só ela é descontada da venda.'
            : 'Ainda não foi descontada. Toque em Adicionar quando receber o aparelho.'}
        </p>
      </div>
    </div>
  );
};
