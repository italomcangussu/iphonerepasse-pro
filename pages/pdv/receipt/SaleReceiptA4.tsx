import React from 'react';
import { formatDateTimeBRL, getCpfOrCnpjLabel } from '../../../utils/inputMasks';
import { getPaymentLabel } from '../../../utils/receiptData';
import { formatSaleNumber } from '../../../utils/saleCode';
import { getSoldItemWarrantyLabel } from '../pdvCalculations';
import { formatCurrency } from '../pdvFormat';
import { pluralizeTradeIns, type SaleReceiptModel } from './saleReceiptModel';

type SectionProps = { receipt: SaleReceiptModel };

const Header: React.FC<SectionProps> = ({ receipt: { sale, businessProfile } }) => (
  <header className="flex justify-between items-start border-b border-gray-300 pb-6 gap-4">
    <div className="flex items-start gap-4">
      {businessProfile?.logoUrl && (
        <img
          src={businessProfile.logoUrl}
          alt="Logo da empresa"
          className="h-16 w-auto max-w-[56mm] object-contain"
        />
      )}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{businessProfile?.name || 'iPhoneRepasse'}</h1>
        {businessProfile?.cnpj && <p className="text-sm text-gray-700 mt-1">CNPJ: {businessProfile.cnpj}</p>}
        {businessProfile?.address && <p className="text-sm text-gray-700">{businessProfile.address}</p>}
        {businessProfile?.phone && <p className="text-sm text-gray-700">Telefone: {businessProfile.phone}</p>}
      </div>
    </div>
    <div className="text-right">
      <p className="text-xs uppercase tracking-[0.2em] text-gray-500">Comprovante de venda</p>
      <p className="text-lg font-semibold mt-2">#{formatSaleNumber(sale)}</p>
      <p className="text-sm text-gray-600 mt-1">{formatDateTimeBRL(sale.date)}</p>
    </div>
  </header>
);

const Parties: React.FC<SectionProps> = ({ receipt: { customerName, customerDetails, sellerName } }) => (
  <section className="grid grid-cols-2 gap-6 mt-6">
    <div className="rounded-lg border border-gray-300 p-4">
      <p className="text-xs uppercase tracking-[0.12em] text-gray-500">Cliente</p>
      <p className="text-base font-medium mt-1">{customerName.value}</p>
      {customerDetails.map((field) => (
        <p key={field.label} className="text-sm text-gray-600 mt-1 break-words">
          {field.label}: {field.value}
        </p>
      ))}
    </div>
    <div className="rounded-lg border border-gray-300 p-4">
      <p className="text-xs uppercase tracking-[0.12em] text-gray-500">Vendedor</p>
      <p className="text-base font-medium mt-1">{sellerName}</p>
    </div>
  </section>
);

const Items: React.FC<SectionProps> = ({ receipt: { sale } }) => (
  <section className="mt-6">
    <h2 className="text-sm uppercase tracking-[0.12em] text-gray-500 mb-2">Itens vendidos</h2>
    <table className="w-full text-sm border border-gray-300">
      <thead className="bg-gray-50">
        <tr>
          <th className="text-left p-3 border-b border-gray-300">Descrição</th>
          <th className="text-right p-3 border-b border-gray-300">Quantidade</th>
          <th className="text-right p-3 border-b border-gray-300">Valor unitário</th>
          <th className="text-right p-3 border-b border-gray-300">Total</th>
        </tr>
      </thead>
      <tbody>
        {sale.items.map((item, index) => (
          <tr key={`${item.id}-${index}`}>
            <td className="p-3 border-b border-gray-200">
              <p className="font-medium">{item.model}</p>
              <p className="text-xs text-gray-500">
                {item.capacity || 'Sem capacidade'} • {item.color || 'Sem cor'} • IMEI/Serial {item.imei || '-'}
              </p>
              {item.condition === 'Seminovo' && item.batteryHealth != null && (
                <p className="text-xs text-gray-500">Saúde da bateria: {item.batteryHealth}%</p>
              )}
              {getSoldItemWarrantyLabel(item) && (
                <p className="text-xs text-gray-600">
                  {getSoldItemWarrantyLabel(item)}
                </p>
              )}
            </td>
            <td className="p-3 text-right border-b border-gray-200">1</td>
            <td className="p-3 text-right border-b border-gray-200">R$ {formatCurrency(item.sellPrice)}</td>
            <td className="p-3 text-right border-b border-gray-200">R$ {formatCurrency(item.sellPrice)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </section>
);

const TradeIns: React.FC<SectionProps> = ({ receipt: { tradeIns } }) => (
  <section className="mt-6">
    <h2 className="text-sm uppercase tracking-[0.12em] text-gray-500 mb-2">Aparelhos recebidos na troca</h2>
    <table className="w-full text-sm border border-gray-300">
      <thead className="bg-gray-50">
        <tr>
          <th className="text-left p-3 border-b border-gray-300">Descrição</th>
          <th className="text-left p-3 border-b border-gray-300">IMEI/Serial</th>
          <th className="text-right p-3 border-b border-gray-300">Valor recebido</th>
        </tr>
      </thead>
      <tbody>
        {tradeIns.map((tradeIn, index) => (
          <tr key={`${tradeIn.id}-${index}`}>
            <td className="p-3 border-b border-gray-200 text-red-700">
              <p className="font-medium">{tradeIn.model}</p>
              <p className="text-xs text-gray-500">
                {tradeIn.capacity || 'Sem capacidade'} • {tradeIn.color || 'Sem cor'}
              </p>
            </td>
            <td className="p-3 border-b border-gray-200 font-mono text-xs">{tradeIn.imei || '-'}</td>
            <td className="p-3 text-right border-b border-gray-200 text-red-700">
              - R$ {formatCurrency(tradeIn.receivedValue || 0)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </section>
);

const PaymentList: React.FC<SectionProps> = ({ receipt: { sale, tradeIns, tradeInSubtotal } }) => (
  <div className="rounded-lg border border-gray-300 p-4">
    <h3 className="text-xs uppercase tracking-[0.12em] text-gray-500 mb-2">Pagamentos</h3>
    <div className="space-y-2 text-sm">
      {sale.paymentMethods.map((payment, index) => (
        <div key={`${payment.type}-${index}`} className="rounded border border-gray-200 px-3 py-2">
          <div className="flex justify-between">
            <span className="font-medium">{getPaymentLabel(payment)}</span>
            <span>R$ {formatCurrency(payment.customerAmount || payment.amount)}</span>
          </div>
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>Líquido loja</span>
            <span>R$ {formatCurrency(payment.amount)}</span>
          </div>
          {payment.customerAmount && payment.customerAmount !== payment.amount && (
            <div className="flex justify-between text-xs text-gray-500">
              <span>Acréscimo</span>
              <span>R$ {formatCurrency((payment.customerAmount || 0) - payment.amount)}</span>
            </div>
          )}
        </div>
      ))}
      {tradeInSubtotal > 0 && (
        <div className="rounded border border-gray-200 px-3 py-2">
          <div className="flex justify-between">
            <span className="font-medium">{pluralizeTradeIns(tradeIns.length)}</span>
            <span>R$ {formatCurrency(tradeInSubtotal)}</span>
          </div>
        </div>
      )}
    </div>
  </div>
);

const Totals: React.FC<SectionProps> = ({ receipt }) => {
  const { sale, negotiatedSubtotal, discountAmount, discountPercent, tradeInSubtotal, cardFeeTotal, paidByCustomerTotal } = receipt;
  return (
    <div className="rounded-lg border border-gray-300 p-4 space-y-2 text-sm">
      <div className="flex justify-between">
        <span>Subtotal</span>
        <span className="font-medium">R$ {formatCurrency(negotiatedSubtotal)}</span>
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
        <span>Subtotal trade-in</span>
        <span className="font-medium text-red-700">- R$ {formatCurrency(tradeInSubtotal)}</span>
      </div>
      <div className="flex justify-between">
        <span>Total líquido loja</span>
        <span className="font-medium">R$ {formatCurrency(sale.total)}</span>
      </div>
      <div className="flex justify-between">
        <span>Acréscimo cartão</span>
        <span>R$ {formatCurrency(cardFeeTotal)}</span>
      </div>
      <div className="flex justify-between border-t border-gray-300 pt-2 font-semibold text-base">
        <span>Total pago pelo cliente</span>
        <span>R$ {formatCurrency(paidByCustomerTotal + tradeInSubtotal)}</span>
      </div>
    </div>
  );
};

const ClientPaymentDetails: React.FC<SectionProps & { amount: number }> = ({ receipt: { sale }, amount }) => (
  <section className="mt-6">
    <h2 className="text-sm uppercase tracking-[0.12em] text-gray-500 mb-2">
      Pagamento da loja ao cliente
    </h2>
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">Valor pago ao cliente</p>
          <p className="text-lg font-semibold mt-1">R$ {formatCurrency(amount)}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">Status</p>
          <p className="font-semibold mt-1">
            {sale.clientPaymentMode === 'immediate' ? 'Pago na hora' : 'Dívida ativa'}
          </p>
        </div>
        {sale.clientPaymentMode === 'immediate' && (
          <>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">Forma de pagamento</p>
              <p className="font-medium mt-1">{sale.clientPaymentMethod}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">Origem</p>
              <p className="font-medium mt-1">{sale.clientPaymentAccount}</p>
            </div>
          </>
        )}
        {sale.clientPaymentMode === 'payable_debt' && sale.clientPaymentDueDate && (
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">Prazo previsto</p>
            <p className="font-medium mt-1">
              {new Date(`${sale.clientPaymentDueDate}T00:00:00`).toLocaleDateString('pt-BR')}
            </p>
          </div>
        )}
      </div>
    </div>
  </section>
);

const ClientPaymentSignature: React.FC<SectionProps> = ({ receipt: { customer } }) => (
  <section className="mt-6">
    <h2 className="text-sm uppercase tracking-[0.12em] text-gray-500 mb-2">
      Identificação do cliente recebedor
    </h2>
    <div className="rounded-lg border border-gray-300 p-4">
      <div className="grid grid-cols-2 gap-4 text-sm mb-6">
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">Nome</p>
          <p className="font-medium mt-1">{customer?.name || 'Não identificado'}</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">
            {getCpfOrCnpjLabel(customer?.cpf)}
          </p>
          <p className="font-medium mt-1">{customer?.cpf || 'Não informado'}</p>
        </div>
      </div>
      <div className="border-t border-gray-300 pt-4">
        <p className="text-xs text-gray-500 mb-6">
          Ao assinar, o cliente declara ter recebido o valor acima referente à diferença de trade-in.
        </p>
        <div className="flex items-end gap-6">
          <div className="flex-1 border-b border-gray-400 pb-1">
            <p className="text-xs text-gray-500 mt-2">Assinatura do cliente</p>
          </div>
          <div className="w-36 border-b border-gray-400 pb-1">
            <p className="text-xs text-gray-500 mt-2">Data</p>
          </div>
        </div>
      </div>
    </div>
  </section>
);

const Footer: React.FC<SectionProps> = ({ receipt: { sale } }) => (
  <footer className="mt-8 border-t border-gray-300 pt-4 text-sm text-gray-700">
    {sale.items.some((item) => getSoldItemWarrantyLabel(item)) ? (
      <div>
        <p className="font-semibold">Garantias por aparelho:</p>
        {sale.items.map((item, index) => {
          const warrantyLabel = getSoldItemWarrantyLabel(item);
          if (!warrantyLabel) return null;
          return (
            <p key={`${item.id}-a4-warranty-${index}`}>
              {item.model}
              {item.capacity ? ` ${item.capacity}` : ''}: {warrantyLabel}
            </p>
          );
        })}
      </div>
    ) : (
      <p>Sem garantia de app para esta venda.</p>
    )}
    <p className="mt-1">Obrigado pela preferência.</p>
  </footer>
);

/** Comprovante em folha A4 (PDF e envio pelo WhatsApp, que o captura pelo id). */
export const SaleReceiptA4: React.FC<SectionProps> = ({ receipt }) => {
  const clientPaymentAmount = receipt.sale.clientPaymentAmount;
  return (
    <div
      id="receipt-content-a4"
      className="hidden print-only print-layout print-layout-a4 text-black bg-white mx-auto w-full max-w-[210mm] border border-gray-300 px-8 py-10"
    >
      <Header receipt={receipt} />
      <Parties receipt={receipt} />
      <Items receipt={receipt} />
      {receipt.tradeIns.length > 0 && <TradeIns receipt={receipt} />}
      <section className="mt-6 grid grid-cols-2 gap-6">
        <PaymentList receipt={receipt} />
        <Totals receipt={receipt} />
      </section>
      {clientPaymentAmount && clientPaymentAmount > 0 && (
        <>
          <ClientPaymentDetails receipt={receipt} amount={clientPaymentAmount} />
          <ClientPaymentSignature receipt={receipt} />
        </>
      )}
      <Footer receipt={receipt} />
    </div>
  );
};
