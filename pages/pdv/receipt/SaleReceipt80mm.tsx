// design-ok: recibo térmico impresso (72 mm); 10–14 px é o tamanho da bobina, não da tela.
import React from 'react';
import { formatDateTimeBRL, getCpfOrCnpjLabel } from '../../../utils/inputMasks';
import { getPaymentLabel } from '../../../utils/receiptData';
import { formatSaleNumber } from '../../../utils/saleCode';
import { getSoldItemWarrantyLabel } from '../pdvCalculations';
import { formatCurrency } from '../pdvFormat';
import { pluralizeTradeIns, type SaleReceiptModel } from './saleReceiptModel';

type SectionProps = { receipt: SaleReceiptModel };

const Header: React.FC<SectionProps> = ({ receipt: { businessProfile } }) => (
  <div className="text-center border-b border-black pb-3 mb-3">
    {businessProfile?.logoUrl && (
      <img
        src={businessProfile.logoUrl}
        alt="Logo da empresa"
        className="mx-auto mb-2 h-10 w-auto max-w-[40mm] object-contain"
      />
    )}
    <h1 className="font-bold uppercase tracking-wide text-[14px]">{businessProfile?.name || 'iPhoneRepasse'}</h1>
    {businessProfile?.address && <p className="text-[10px] mt-1 leading-tight">{businessProfile.address}</p>}
    {businessProfile?.cnpj && <p className="text-[10px] mt-1">CNPJ: {businessProfile.cnpj}</p>}
  </div>
);

const SaleInfo: React.FC<SectionProps> = ({ receipt: { sale, customerName, customerDetails, sellerName } }) => (
  <div className="text-[11px] space-y-1 mb-3">
    <p className="font-semibold">Venda #{formatSaleNumber(sale)}</p>
    <p>{formatDateTimeBRL(sale.date)}</p>
    <p>Cliente: {customerName.value}</p>
    {customerDetails.map((field) => (
      <p key={field.label} className="break-all">{field.label}: {field.value}</p>
    ))}
    <p>Vendedor: {sellerName}</p>
  </div>
);

const Items: React.FC<SectionProps> = ({ receipt: { sale } }) => (
  <div className="border-y border-black py-2 space-y-2 text-[11px]">
    {sale.items.map((item, index) => (
      <div key={`${item.id}-${index}`}>
        <p className="font-semibold">
          {item.model}
          {item.capacity ? ` ${item.capacity}` : ''}
        </p>
        <p className="text-[10px] leading-tight break-all">IMEI/Serial: {item.imei || '-'}</p>
        <p className="text-[10px] leading-tight">Cor: {item.color || 'Sem cor'}</p>
        {item.condition === 'Seminovo' && item.batteryHealth != null && (
          <p className="text-[10px] leading-tight">Saúde da bateria: {item.batteryHealth}%</p>
        )}
        {getSoldItemWarrantyLabel(item) && (
          <p className="text-[10px] leading-tight">
            {getSoldItemWarrantyLabel(item)}
          </p>
        )}
        <div className="flex justify-between">
          <span>1 x R$ {formatCurrency(item.sellPrice)}</span>
          <span>R$ {formatCurrency(item.sellPrice)}</span>
        </div>
      </div>
    ))}
  </div>
);

const TradeIns: React.FC<SectionProps> = ({ receipt: { tradeIns } }) => (
  <div className="mt-3 border-t border-black pt-2 text-[11px] space-y-2">
    <p className="font-semibold">Aparelhos de entrada</p>
    {tradeIns.map((tradeIn, index) => (
      <div key={`${tradeIn.id}-${index}`} className="space-y-0.5">
        <p className="leading-tight wrap-break-word">
          (-) {tradeIn.model}
          {tradeIn.capacity ? ` ${tradeIn.capacity}` : ''}
          {tradeIn.color ? ` • ${tradeIn.color}` : ''}
        </p>
        <p className="text-[10px] leading-tight break-all">IMEI/Serial: {tradeIn.imei || '-'}</p>
        <div className="flex justify-between text-red-700">
          <span>Valor recebido</span>
          <span>- R$ {formatCurrency(tradeIn.receivedValue || 0)}</span>
        </div>
      </div>
    ))}
  </div>
);

const Totals: React.FC<SectionProps> = ({ receipt }) => {
  const { sale, negotiatedSubtotal, discountAmount, discountPercent, tradeInSubtotal, cardFeeTotal, paidByCustomerTotal } = receipt;
  return (
    <div className="border-t border-black mt-3 pt-2 text-[11px] space-y-1">
      <div className="flex justify-between">
        <span>Subtotal</span>
        <span>R$ {formatCurrency(negotiatedSubtotal)}</span>
      </div>
      {discountAmount > 0 && (
        <div className="flex justify-between text-red-700">
          <span>
            Desconto
            {sale.discountType === 'percent' && discountPercent !== null
              ? ` (${discountPercent.toFixed(2)}%)`
              : ''}
          </span>
          <span>- R$ {formatCurrency(discountAmount)}</span>
        </div>
      )}
      <div className="flex justify-between">
        <span>Subtotal após desconto</span>
        <span>R$ {formatCurrency(negotiatedSubtotal - discountAmount)}</span>
      </div>
      <div className="flex justify-between">
        <span>Subtotal troca</span>
        <span>- R$ {formatCurrency(tradeInSubtotal)}</span>
      </div>
      <div className="flex justify-between font-bold text-[13px]">
        <span>Total líquido</span>
        <span>R$ {formatCurrency(sale.total)}</span>
      </div>
      <div className="flex justify-between">
        <span>Acréscimo cartão</span>
        <span>R$ {formatCurrency(cardFeeTotal)}</span>
      </div>
      <div className="flex justify-between font-semibold">
        <span>Total cliente</span>
        <span>R$ {formatCurrency(paidByCustomerTotal + tradeInSubtotal)}</span>
      </div>
    </div>
  );
};

const Payments: React.FC<SectionProps> = ({ receipt: { sale, tradeIns, tradeInSubtotal } }) => (
  <div className="mt-3 border-t border-black pt-2 text-[11px]">
    <p className="font-semibold mb-1">Pagamentos</p>
    {sale.paymentMethods.map((payment, index) => (
      <div key={`${payment.type}-${index}`} className="space-y-0.5 mb-1.5 last:mb-0">
        <div className="flex justify-between">
          <span>{getPaymentLabel(payment)}</span>
          <span>R$ {formatCurrency(payment.customerAmount || payment.amount)}</span>
        </div>
        {payment.customerAmount && payment.customerAmount !== payment.amount && (
          <div className="flex justify-between text-[10px]">
            <span>Líquido loja</span>
            <span>R$ {formatCurrency(payment.amount)}</span>
          </div>
        )}
      </div>
    ))}
    {tradeInSubtotal > 0 && (
      <div className="flex justify-between mt-1">
        <span>{pluralizeTradeIns(tradeIns.length)}</span>
        <span>R$ {formatCurrency(tradeInSubtotal)}</span>
      </div>
    )}
  </div>
);

const ClientPayment: React.FC<SectionProps & { amount: number }> = ({ receipt: { sale, customer }, amount }) => (
  <div className="mt-3 border-t border-black pt-2 text-[11px] space-y-1">
    <p className="font-semibold">Pagamento da loja ao cliente</p>
    <div className="flex justify-between">
      <span>Diferença</span>
      <span>R$ {formatCurrency(amount)}</span>
    </div>
    {sale.clientPaymentMode === 'immediate' && (
      <>
        <div className="flex justify-between">
          <span>Forma</span>
          <span>{sale.clientPaymentMethod}</span>
        </div>
        <div className="flex justify-between">
          <span>Origem</span>
          <span>{sale.clientPaymentAccount}</span>
        </div>
        <div className="flex justify-between font-semibold">
          <span>Status</span>
          <span>PAGO</span>
        </div>
      </>
    )}
    {sale.clientPaymentMode === 'payable_debt' && (
      <div className="flex justify-between font-semibold">
        <span>Status</span>
        <span>DÍVIDA ATIVA</span>
      </div>
    )}
    <div className="mt-2 border-t border-dashed border-black pt-2">
      <p className="font-semibold">Recebedor</p>
      <p>{customer?.name || 'Não identificado'}</p>
      <p>{getCpfOrCnpjLabel(customer?.cpf)}: {customer?.cpf || 'Não informado'}</p>
      <p className="mt-3">Assinatura:</p>
      <p className="mt-5">_________________________</p>
    </div>
  </div>
);

const Footer: React.FC<SectionProps> = ({ receipt: { sale } }) => (
  <div className="mt-3 border-t border-black pt-3 text-center text-[10px]">
    {sale.items.some((item) => getSoldItemWarrantyLabel(item)) ? (
      <>
        <p className="font-semibold">Garantias por aparelho</p>
        {sale.items.map((item, index) => {
          const warrantyLabel = getSoldItemWarrantyLabel(item);
          if (!warrantyLabel) return null;
          return (
            <p key={`${item.id}-warranty-${index}`}>
              {item.model}: {warrantyLabel}
            </p>
          );
        })}
      </>
    ) : (
      <p>Sem garantia de app para esta venda.</p>
    )}
    <p className="mt-2">Obrigado pela preferência.</p>
  </div>
);

/** Cupom da impressora térmica (bobina de 80 mm). */
export const SaleReceipt80mm: React.FC<SectionProps> = ({ receipt }) => {
  const clientPaymentAmount = receipt.sale.clientPaymentAmount;
  return (
    <div
      id="receipt-content-80mm"
      className="hidden print-only print-layout print-layout-80mm text-left font-mono text-black bg-white mx-auto w-[72mm] max-w-[72mm] border border-black/20 px-2 py-4"
    >
      <Header receipt={receipt} />
      <SaleInfo receipt={receipt} />
      <Items receipt={receipt} />
      {receipt.tradeIns.length > 0 && <TradeIns receipt={receipt} />}
      <Totals receipt={receipt} />
      <Payments receipt={receipt} />
      {clientPaymentAmount && clientPaymentAmount > 0 && <ClientPayment receipt={receipt} amount={clientPaymentAmount} />}
      <Footer receipt={receipt} />
    </div>
  );
};
