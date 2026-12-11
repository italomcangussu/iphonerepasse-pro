import React from 'react';
import type { ReservationDepositPart, ReservationTradeIn } from '../../types';
import { formatCurrencyBRL } from '../../utils/inputMasks';
import { isDebtDepositPart, reservationRemainingAmount, sumDepositParts, sumPaidDepositParts } from '../../lib/reservationDeposits';

const BalanceLine: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex justify-between gap-2"><dt className="app-text-muted">{label}</dt><dd className="app-text-primary">{value}</dd></div>
);

interface PaymentBalanceProps {
  price: number;
  parts: ReservationDepositPart[];
  tradeIn: ReservationTradeIn | null;
}

export const PaymentBalance: React.FC<PaymentBalanceProps> = ({ price, parts, tradeIn }) => {
  const paid = sumPaidDepositParts(parts);
  const debt = sumDepositParts(parts.filter(isDebtDepositPart));
  const surcharge = parts.reduce((total, part) => total + (part.feeAmount ?? 0), 0);
  return (
    <dl className="rounded-ios-lg border app-border app-surface-soft p-3 text-sm space-y-1" aria-label="Resumo do pagamento">
      <BalanceLine label="Valor do aparelho" value={formatCurrencyBRL(price)} />
      {paid > 0 && <BalanceLine label="Sinais pagos" value={`− ${formatCurrencyBRL(paid)}`} />}
      {!!tradeIn?.value && <BalanceLine label="Troca" value={`− ${formatCurrencyBRL(tradeIn.value)}`} />}
      <div className="flex justify-between gap-2 border-t app-border pt-1 font-semibold">
        <dt className="app-text-primary">Falta pagar</dt>
        <dd className="app-text-primary">{formatCurrencyBRL(reservationRemainingAmount(price, parts, tradeIn))}</dd>
      </div>
      {debt > 0 && <BalanceLine label="Dele, fica devendo (dívida na venda)" value={formatCurrencyBRL(debt)} />}
      {surcharge > 0 && <BalanceLine label="Acréscimo do cartão, pago pelo cliente" value={formatCurrencyBRL(surcharge)} />}
    </dl>
  );
};
