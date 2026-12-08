import React from 'react';
import { Battery } from 'lucide-react';
import { ObservationsList } from '../../../components/ObservationsList';
import { supportsDeviceRam } from '../../../components/stock-form/stockDeviceOptions';
import { Condition, type StockItem } from '../../../types';

// Mesmas faixas do selo de bateria do estoque (>89 verde, >79 âmbar, senão vermelho).
const getBatteryTextClass = (batteryHealth: number): string => {
  if (batteryHealth > 89) return 'text-green-600 dark:text-green-400';
  if (batteryHealth > 79) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
};

const ProductOptionDescription: React.FC<{ item: StockItem }> = ({ item }) => (
  <span className="block space-y-0.5">
    <span className="flex items-center gap-1.5 min-w-0">
      {item.condition === Condition.USED && item.batteryHealth != null && (
        <span className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${getBatteryTextClass(item.batteryHealth)}`}>
          <Battery size={12} aria-hidden="true" />
          {item.batteryHealth}%
        </span>
      )}
      <span className="truncate">
        {item.color || 'Sem cor'}
        {item.hasBox ? ' · Com caixa' : ''}
      </span>
    </span>
    <span className="block truncate tabular-nums">
      IMEI/Serial: {item.imei || '—'}
    </span>
    <ObservationsList raw={item.observations} label={null} inline className="mt-0.5" />
  </span>
);

const productLabel = (item: StockItem): string =>
  `${item.model}${supportsDeviceRam(item.type) && item.ram ? ` ${item.ram} RAM` : ''}${item.capacity ? ` ${item.capacity}` : ''}`;

/** Opções do busca-produto: aparelhos da loja/condição que ainda não estão no carrinho. */
export const buildProductOptions = (stockItems: StockItem[], cartItems: StockItem[]) => {
  const cartIds = new Set(cartItems.map((item) => item.id));
  return stockItems.filter((item) => !cartIds.has(item.id)).map((item) => ({
    id: item.id,
    label: productLabel(item),
    // Texto puro em que filterProductSearchOptions procura.
    subLabel: `IMEI/Serial: ${item.imei || '-'} • ${item.color || 'Sem cor'} • R$ ${item.sellPrice.toLocaleString('pt-BR')} • ${item.condition}`,
    description: <ProductOptionDescription item={item} />,
    trailing: (
      <span className="text-sm font-semibold tabular-nums">
        R$ {item.sellPrice.toLocaleString('pt-BR')}
      </span>
    )
  }));
};
