import React from 'react';
import { AnimatePresence, m } from 'framer-motion';
import type { PaymentMethod } from '../../../types';
import { PDV_PAYMENT_METHODS, getPaymentTypeLabel } from '../../../utils/payments';
import { PaymentListItem } from './PaymentListItem';

type PaymentMethodsSectionProps = {
  payments: PaymentMethod[];
  hasPaymentPending: boolean;
  reducedMotion: boolean;
  onSelectType: (type: PaymentMethod['type']) => void;
  onRemovePayment: (index: number) => void;
  tradeInValue: number;
  tradeInCount: number;
  paymentError?: string;
};

const PaymentTypeButtons: React.FC<Pick<PaymentMethodsSectionProps, 'hasPaymentPending' | 'reducedMotion' | 'onSelectType'>> = ({
  hasPaymentPending,
  reducedMotion,
  onSelectType
}) => (
  <div className="grid grid-cols-2 gap-2 mb-3">
    {PDV_PAYMENT_METHODS.map((type) => (
      <m.button
        key={type}
        disabled={!hasPaymentPending}
        onClick={() => onSelectType(type as PaymentMethod['type'])}
        whileTap={reducedMotion || !hasPaymentPending ? undefined : { scale: 0.96 }}
        transition={{ type: 'tween', ease: [0.32, 0.72, 0, 1], duration: 0.15 }}
        className="ios-button-secondary text-ios-caption disabled:opacity-40 disabled:cursor-not-allowed"
      >
        {getPaymentTypeLabel(type)}
      </m.button>
    ))}
  </div>
);

const TradeInPaymentRow: React.FC<{ value: number; count: number }> = ({ value, count }) => (
  <div className="flex justify-between items-center app-surface-soft rounded-ios px-3 py-2.5">
    <span className="text-ios-subhead app-text-secondary">
      Troca ({count} aparelho{count !== 1 ? 's' : ''})
    </span>
    <span className="text-ios-subhead font-medium app-text-primary tabular-nums">
      R$ {value.toLocaleString('pt-BR')}
    </span>
  </div>
);

const PaymentError: React.FC<{ message?: string; reducedMotion: boolean }> = ({ message, reducedMotion }) => (
  <AnimatePresence>
    {message && (
      <m.p
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
        className="text-xs text-red-600 mt-2"
        role="alert"
      >
        {message}
      </m.p>
    )}
  </AnimatePresence>
);

/** Formas de pagamento do passo 3: escolher o tipo, ver o que já foi lançado e o erro de pagamento. */
export const PaymentMethodsSection: React.FC<PaymentMethodsSectionProps> = (props) => (
  <div className="mt-3 md:mt-5 lg:mt-4">
    <p className="ios-section-header px-0 mb-2">Forma de Pagamento</p>
    <PaymentTypeButtons {...props} />

    <div className="space-y-2">
      <AnimatePresence initial={false}>
        {props.payments.map((payment, index) => (
          <PaymentListItem
            key={`${payment.type}-${index}-${payment.amount}-${payment.source || 'pdv'}`}
            payment={payment}
            reducedMotion={props.reducedMotion}
            onRemove={() => props.onRemovePayment(index)}
          />
        ))}
      </AnimatePresence>
      {props.tradeInValue > 0 && <TradeInPaymentRow value={props.tradeInValue} count={props.tradeInCount} />}
    </div>
    <PaymentError message={props.paymentError} reducedMotion={props.reducedMotion} />
  </div>
);
