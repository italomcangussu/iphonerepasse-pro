import React from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { iosSpring } from '../../../components/motion/transitions';
import { Condition, type StockItem } from '../../../types';
import type { StoreWarrantyDays, WarrantyDaysByItem } from '../pdvCalculations';

type StoreWarrantyCardProps = {
  cartItems: StockItem[];
  itemWarrantyDays: WarrantyDaysByItem;
  onWarrantyChange: (stockItemId: string, days: StoreWarrantyDays) => void;
  reducedMotion: boolean;
};

const WarrantyRow: React.FC<{ item: StockItem; days: number; onChange: (days: StoreWarrantyDays) => void }> = ({ item, days, onChange }) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-ios-lg bg-white/70 dark:bg-surface-dark-100/70 border border-green-200/70 dark:border-green-900/40 px-3 py-3">
    <div className="min-w-0">
      <p className="text-sm font-semibold app-text-primary truncate">
        {item.model}
        {item.capacity ? ` ${item.capacity}` : ''}
      </p>
      <p className="text-xs app-text-muted break-all">IMEI/Serial: {item.imei || '-'}</p>
    </div>
    <select
      className="ios-input w-full sm:w-36 shrink-0"
      value={days}
      onChange={(event) => onChange(Number(event.target.value) as StoreWarrantyDays)}
    >
      <option value={90}>90 dias</option>
      <option value={180}>180 dias</option>
      <option value={365}>1 ano</option>
    </select>
  </div>
);

/** Garantia de loja por aparelho seminovo do carrinho; some quando não há seminovo. */
export const StoreWarrantyCard: React.FC<StoreWarrantyCardProps> = ({ cartItems, itemWarrantyDays, onWarrantyChange, reducedMotion }) => {
  const usedItems = cartItems.filter((item) => item.condition === Condition.USED);
  return (
    <AnimatePresence initial={false}>
      {usedItems.length > 0 && (
        <m.div
          key="pdv-store-warranty"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
          transition={iosSpring}
          className="ios-card p-4 md:p-5 lg:p-4 border-green-200 dark:border-green-900/40 bg-green-50/70 dark:bg-green-900/10"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary flex items-center gap-2">
                <ShieldCheck size={20} className="text-green-600" />
                Garantia
              </h3>
              <p className="text-sm app-text-secondary mt-1">
                Defina a garantia de loja para cada aparelho seminovo.
              </p>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {usedItems.map((item) => (
              <WarrantyRow
                key={item.id}
                item={item}
                days={itemWarrantyDays[item.id] || 90}
                onChange={(days) => onWarrantyChange(item.id, days)}
              />
            ))}
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
};
