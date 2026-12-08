import React from 'react';
import { Battery, Trash2 } from 'lucide-react';
import { Condition } from '../../../types';
import { maskDecimalInput, parseDecimalBRL } from '../../../utils/inputMasks';
import { roundCurrency } from '../../../utils/pdvPricing';
import { formatCurrency } from '../pdvFormat';
import { isReservationTradeInIncomplete, type PdvTradeInItem } from '../reservationTradeIns';

type TradeInHandlers = {
  onAdd: () => void;
  onEdit: (item: PdvTradeInItem) => void;
  onPriceChange: (tradeInId: string, price: number) => void;
  onRemove: (tradeInId: string) => void;
};

type TradeInCardProps = TradeInHandlers & {
  items: PdvTradeInItem[];
  totalValue: number;
};

type TradeInItemCardProps = Omit<TradeInHandlers, 'onAdd'> & { item: PdvTradeInItem };

/** Mesmas faixas do selo de bateria do estoque (>89 verde, >79 laranja, senão vermelho). */
const batteryColor = (batteryHealth: number): string => {
  if (batteryHealth > 89) return '#34C759';
  if (batteryHealth > 79) return '#FF9500';
  return '#FF3B30';
};

/** Valor digitado vira número não negativo em centavos; texto inválido vira zero. */
const parseTradeInPrice = (input: string): number => {
  const next = parseDecimalBRL(maskDecimalInput(input, { maxDecimals: 2 }));
  return Number.isFinite(next) ? roundCurrency(Math.max(0, next)) : 0;
};

const TradeInBadges: React.FC<{ item: PdvTradeInItem }> = ({ item }) => (
  <div className="flex items-center gap-4 mt-2">
    {item.reservationTradeIn && (
      <span className="text-ios-caption font-semibold text-accent-700 dark:text-accent-300">Da reserva</span>
    )}
    {item.condition === Condition.USED && item.batteryHealth && (
      <span className="flex items-center gap-1 text-ios-caption font-semibold" style={{ color: batteryColor(item.batteryHealth) }}>
        <Battery size={14} />
        {item.batteryHealth}%
      </span>
    )}
    <span className="text-ios-caption app-text-muted">{item.condition}</span>
  </div>
);

const ReservationTradeInStatus: React.FC<{ item: PdvTradeInItem; onEdit: (item: PdvTradeInItem) => void }> = ({ item, onEdit }) => (
  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
    <p className="text-sm app-text-secondary">
      {isReservationTradeInIncomplete(item) ? 'Falta informar IMEI/Serial, condição e bateria.' : 'Dados conferidos.'}
    </p>
    <button
      type="button"
      className="ios-button-secondary inline-flex min-h-[44px] items-center px-3 text-sm"
      onClick={() => onEdit(item)}
    >
      {item.reservationTradeIn?.pending ? 'Completar dados' : 'Editar dados'}
    </button>
  </div>
);

const TradeInItemCard: React.FC<TradeInItemCardProps> = ({ item, onEdit, onPriceChange, onRemove }) => (
  <div className="ios-card p-3 border-2 border-accent-500 bg-accent-50 dark:bg-accent-900/20">
    <div className="flex justify-between items-start">
      <div className="min-w-0 flex-1">
        <p className="font-bold app-text-primary text-base">{item.model}</p>
        <p className="text-sm app-text-muted">
          {[item.capacity, item.color || 'N/A'].filter(Boolean).join(' · ')} · IMEI/Serial {item.imei || '-'}
        </p>
        <TradeInBadges item={item} />
      </div>
      <div className="flex items-center gap-3 ml-3 shrink-0">
        <label className="flex flex-col items-end text-base font-bold text-accent-600 dark:text-accent-400">
          <span className="text-ios-caption uppercase tracking-wide app-text-muted font-medium">R$ {formatCurrency(item.purchasePrice || 0)}</span>
          <input
            type="text"
            inputMode="decimal"
            aria-label={`Valor recebido da troca ${item.model}`}
            value={item.purchasePrice ? String(item.purchasePrice).replace('.', ',') : ''}
            placeholder="0,00"
            onChange={(event) => onPriceChange(item.id, parseTradeInPrice(event.target.value))}
            className="w-24 min-h-[44px] text-right text-base bg-transparent border-b border-accent-300 dark:border-accent-700 focus:outline-none focus:border-accent-500 tabular-nums"
          />
        </label>
        <button
          onClick={() => onRemove(item.id)}
          className="w-11 h-11 hit-target-44 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors"
          aria-label={`Remover troca ${item.model}`}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
    {item.reservationTradeIn && <ReservationTradeInStatus item={item} onEdit={onEdit} />}
  </div>
);

/** Aparelhos recebidos como parte do pagamento, com valor editável. */
export const TradeInCard: React.FC<TradeInCardProps> = ({ items, totalValue, onAdd, ...itemHandlers }) => (
  <div className="ios-card p-4 md:p-5 lg:p-4">
    <div className="flex justify-between items-center mb-3 lg:mb-2">
      <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary">Troca (Trade-In)</h3>
      <button
        type="button"
        onClick={onAdd}
        className="-mr-2 inline-flex min-h-[44px] items-center rounded-ios px-2 text-brand-500 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 text-ios-subhead font-medium transition-colors"
      >
        + Adicionar
      </button>
    </div>
    {items.length > 0 ? (
      <div className="space-y-2">
        {items.map((item, index) => (
          <TradeInItemCard key={`${item.id}-${index}`} item={item} {...itemHandlers} />
        ))}
        <div className="pt-1 text-sm app-text-secondary flex justify-between">
          <span>Subtotal das entradas</span>
          <span className="font-semibold">R$ {totalValue.toLocaleString('pt-BR')}</span>
        </div>
      </div>
    ) : (
      <p className="text-sm app-text-muted">
        Nenhum aparelho de troca adicionado.
      </p>
    )}
  </div>
);
