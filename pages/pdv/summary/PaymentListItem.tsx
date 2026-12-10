import React from 'react';
import { m } from 'framer-motion';
import { X } from 'lucide-react';
import { iosSpring } from '../../../components/motion/transitions';
import type { PaymentMethod } from '../../../types';
import { getCardBrandLabel } from '../../../utils/cardFees';
import { getPaymentTypeLabel } from '../../../utils/payments';

type PaymentListItemProps = {
  payment: PaymentMethod;
  reducedMotion: boolean;
  onRemove: () => void;
};

const formatCustomerAmount = (payment: PaymentMethod): string =>
  payment.customerAmount ? ` • Cliente R$ ${payment.customerAmount.toLocaleString('pt-BR')}` : '';

const CreditCardDetail: React.FC<{ payment: PaymentMethod }> = ({ payment }) => (
  <p className="text-xs app-text-muted truncate">
    {getCardBrandLabel(payment.cardBrand)}
    {payment.feeRate ? ` • Taxa ${payment.feeRate.toFixed(2)}%` : ''}
    {formatCustomerAmount(payment)}
  </p>
);

const DebitCardDetail: React.FC<{ payment: PaymentMethod }> = ({ payment }) => (
  <p className="text-xs app-text-muted truncate">
    Taxa {payment.feeRate ? payment.feeRate.toFixed(2) : '0.00'}%
    {formatCustomerAmount(payment)}
  </p>
);

const DebtDetail: React.FC<{ payment: PaymentMethod }> = ({ payment }) => (
  <p className="text-xs app-text-muted truncate">
    {payment.debtInstallments ? `${payment.debtInstallments}x • ` : ''}
    {payment.debtDueDate ? `Venc.: ${new Date(`${payment.debtDueDate}T00:00:00`).toLocaleDateString('pt-BR')} • ` : ''}
    {payment.debtNotes || 'Pagamento pendente'}
  </p>
);

const TYPE_DETAILS: Partial<Record<PaymentMethod['type'], React.FC<{ payment: PaymentMethod }>>> = {
  'Cartão': CreditCardDetail,
  'Cartão Débito': DebitCardDetail,
  'Devedor': DebtDetail
};

const PaymentTitle: React.FC<{ payment: PaymentMethod; isReservationDeposit: boolean }> = ({ payment, isReservationDeposit }) => {
  if (isReservationDeposit) {
    return <span className="text-ios-subhead app-text-secondary">Sinal já pago</span>;
  }
  const installments = payment.type === 'Cartão' && payment.installments ? ` ${payment.installments}x` : '';
  return (
    <span className="text-ios-subhead app-text-secondary">
      {getPaymentTypeLabel(payment.type)}
      {installments}
    </span>
  );
};

const PaymentDescription: React.FC<{ payment: PaymentMethod; isReservationDeposit: boolean }> = ({ payment, isReservationDeposit }) => {
  const TypeDetail = TYPE_DETAILS[payment.type];
  return (
    <div className="min-w-0">
      <PaymentTitle payment={payment} isReservationDeposit={isReservationDeposit} />
      {isReservationDeposit && (
        <p className="text-xs text-green-600 dark:text-green-400">
          {getPaymentTypeLabel(payment.type)} registrado anteriormente na reserva
        </p>
      )}
      {payment.account && <p className="text-xs app-text-muted">Conta: {payment.account}</p>}
      {TypeDetail && <TypeDetail payment={payment} />}
    </div>
  );
};

/** Uma forma de pagamento já lançada; o sinal da reserva aparece como já pago e não sai da lista. */
export const PaymentListItem: React.FC<PaymentListItemProps> = ({ payment, reducedMotion, onRemove }) => {
  const isReservationDeposit = payment.source === 'reservation_deposit';
  return (
    <m.div
      layout
      initial={reducedMotion ? false : { opacity: 0, y: -10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 60, scale: 0.94, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
      transition={iosSpring}
      className="flex justify-between items-center app-surface-soft rounded-ios px-3 py-2.5"
    >
      <PaymentDescription payment={payment} isReservationDeposit={isReservationDeposit} />
      <div className="flex items-center gap-3">
        <span className="text-ios-subhead font-medium app-text-primary tabular-nums">
          R$ {(payment.customerAmount || payment.amount).toLocaleString('pt-BR')}
        </span>
        {isReservationDeposit ? (
          <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700 dark:bg-green-900/20 dark:text-green-300">
            Já pago
          </span>
        ) : (
          <m.button
            onClick={onRemove}
            whileTap={reducedMotion ? undefined : { scale: 0.85 }}
            className="w-11 h-11 hit-target-44 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors"
            aria-label="Remover pagamento"
          >
            <X size={16} />
          </m.button>
        )}
      </div>
    </m.div>
  );
};
