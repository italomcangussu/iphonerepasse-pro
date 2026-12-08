import React from 'react';
import { AlertCircle, Check } from 'lucide-react';

type CompletionChecklistProps = {
  hasSeller: boolean;
  hasStore: boolean;
  hasClient: boolean;
  cartCount: number;
  isPaymentBalanced: boolean;
};

const chipClass = (done: boolean): string =>
  `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
    done
      ? 'bg-green-50 text-green-700 dark:bg-green-900/25 dark:text-green-300'
      : 'bg-red-50 text-red-700 dark:bg-red-900/25 dark:text-red-300'
  }`;

/** Etapa 3: o que já está pronto e o que falta para finalizar a venda. */
export const CompletionChecklist: React.FC<CompletionChecklistProps> = ({ hasSeller, hasStore, hasClient, cartCount, isPaymentBalanced }) => {
  const items = [
    { label: 'Vendedor', done: hasSeller },
    { label: 'Loja', done: hasStore },
    { label: 'Cliente', done: hasClient },
    { label: `${cartCount} aparelho${cartCount !== 1 ? 's' : ''}`, done: cartCount > 0 },
    { label: 'Pagamento', done: isPaymentBalanced }
  ];
  return (
    <div className="space-y-3 md:space-y-4">
      <section className="ios-card p-3" aria-labelledby="pdv-checklist-title">
        <h3 id="pdv-checklist-title" className="sr-only">Checklist de Conclusão</h3>
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item.label} className={chipClass(item.done)}>
              {item.done ? <Check size={14} aria-hidden="true" /> : <AlertCircle size={14} aria-hidden="true" />}
              <span className="sr-only">{item.done ? 'OK:' : 'Pendente:'}</span>
              {item.label}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
