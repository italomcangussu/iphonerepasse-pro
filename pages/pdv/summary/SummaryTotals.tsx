import React from 'react';
import { formatCurrency } from '../pdvFormat';

type SummaryTotalsProps = {
  originalSubtotal: number;
  negotiatedSubtotal: number;
  discountAmount: number;
  discountPercentSuffix: string;
  tradeInCount: number;
  tradeInValue: number;
  totalToPay: number;
};

type PaidTotalsProps = {
  totalPaidNet: number;
  cardSurchargeTotal: number;
  /** Já somado ao valor das trocas. */
  totalPaidByCustomer: number;
};

const SummaryLine: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="flex justify-between app-text-muted">
    <span className="text-ios-subhead">{label}</span>
    <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(value)}</span>
  </div>
);

/** Linhas de preço do resumo: tabela, negociado, descontos, trocas e o total a pagar. */
export const SummaryTotals: React.FC<SummaryTotalsProps> = ({
  originalSubtotal,
  negotiatedSubtotal,
  discountAmount,
  discountPercentSuffix,
  tradeInCount,
  tradeInValue,
  totalToPay
}) => (
  <>
    <SummaryLine label="Preço de tabela" value={originalSubtotal} />
    <SummaryLine label="Subtotal negociado" value={negotiatedSubtotal} />
    {discountAmount > 0 && (
      <div className="flex justify-between text-red-600">
        <span className="text-ios-subhead">
          Desconto
          {discountPercentSuffix}
        </span>
        <span className="text-ios-subhead font-medium">- R$ {formatCurrency(discountAmount)}</span>
      </div>
    )}
    <SummaryLine label="Subtotal após desconto" value={negotiatedSubtotal - discountAmount} />
    {tradeInCount > 0 && (
      <div className="flex justify-between text-green-600">
        <span className="text-ios-subhead">Desconto Troca ({tradeInCount})</span>
        <span className="text-ios-subhead font-medium">- R$ {formatCurrency(tradeInValue)}</span>
      </div>
    )}
    <div className="border-t app-border pt-3 flex justify-between items-center">
      <span className="text-ios-title-3 font-bold app-text-primary">Total</span>
      <span className="text-ios-title-2 md:text-ios-large font-bold text-brand-500 tabular-nums">
        R$ {formatCurrency(totalToPay)}
      </span>
    </div>
  </>
);

/** Recebido até agora; antes do primeiro pagamento seriam três zeros empurrando as formas de pagamento. */
export const PaidTotals: React.FC<PaidTotalsProps> = ({ totalPaidNet, cardSurchargeTotal, totalPaidByCustomer }) => (
  <>
    <SummaryLine label="Total líquido recebido" value={totalPaidNet} />
    <SummaryLine label="Acréscimo cartão" value={cardSurchargeTotal} />
    <SummaryLine label="Total pago pelo cliente" value={totalPaidByCustomer} />
  </>
);
