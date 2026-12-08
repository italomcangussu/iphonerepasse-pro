import React from 'react';
import type { StockItem } from '../../../types';
import { maskDecimalInput } from '../../../utils/inputMasks';
import { formatCurrency } from '../pdvFormat';

type NegotiationPanelProps = {
  cartItems: StockItem[];
  negotiatedPriceInput: string;
  onNegotiatedPriceChange: (value: string) => void;
  onNegotiatedPriceBlur: () => void;
  originalSubtotal: number;
  negotiatedSubtotal: number;
  hasNegotiatedPriceChange: boolean;
  discountAmount: number;
  discountPercentSuffix: string;
  onOpenDiscount: () => void;
  pricingError?: string;
};

const SingleItemPrice: React.FC<Pick<NegotiationPanelProps, 'negotiatedPriceInput' | 'onNegotiatedPriceChange' | 'onNegotiatedPriceBlur' | 'originalSubtotal'>> = ({
  negotiatedPriceInput,
  onNegotiatedPriceChange,
  onNegotiatedPriceBlur,
  originalSubtotal
}) => (
  <>
    <label htmlFor="pdv-negotiated-price" className="ios-label">Valor negociado do aparelho</label>
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ios-subhead app-text-muted" aria-hidden="true">R$</span>
      <input
        id="pdv-negotiated-price"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="ios-input pl-11 tabular-nums font-semibold"
        placeholder="0,00"
        onFocus={(e) => e.target.select()}
        value={maskDecimalInput(negotiatedPriceInput)}
        onChange={(event) => onNegotiatedPriceChange(event.target.value)}
        onBlur={onNegotiatedPriceBlur}
      />
    </div>
    <p className="text-ios-footnote app-text-muted">
      Preço de tabela: R$ {formatCurrency(originalSubtotal)}. Altere apenas se houver negociação.
    </p>
  </>
);

const CartPriceList: React.FC<{ cartItems: StockItem[] }> = ({ cartItems }) => (
  <div className="space-y-2">
    <p className="ios-label">Aparelhos no carrinho</p>
    {cartItems.map((item) => (
      <div key={item.id} className="flex justify-between gap-3 text-sm">
        <span className="truncate">{item.model} {item.capacity || ''}</span>
        <span className="font-medium">R$ {formatCurrency(item.sellPrice)}</span>
      </div>
    ))}
  </div>
);

const PriceNotes: React.FC<NegotiationPanelProps> = ({
  hasNegotiatedPriceChange,
  negotiatedSubtotal,
  originalSubtotal,
  discountAmount,
  discountPercentSuffix,
  pricingError
}) => {
  const isAbove = negotiatedSubtotal > originalSubtotal;
  return (
    <>
      {hasNegotiatedPriceChange && (
        <p className={`text-xs ${isAbove ? 'text-emerald-600' : 'text-amber-600'}`}>
          {isAbove ? 'Acima' : 'Abaixo'} do preço cadastrado (R$ {formatCurrency(originalSubtotal)})
        </p>
      )}
      {discountAmount > 0 && (
        <p className="text-xs text-emerald-600">
          Desconto aplicado: -R$ {formatCurrency(discountAmount)}
          {discountPercentSuffix}
        </p>
      )}
      {pricingError && (
        <p className="text-xs text-red-600" role="alert">
          {pricingError}
        </p>
      )}
    </>
  );
};

/** Ajuste de preço da venda: valor negociado (um aparelho) e desconto sobre o negociado. */
export const NegotiationPanel: React.FC<NegotiationPanelProps> = (props) => (
  <div className="rounded-ios-lg border app-border p-3 space-y-2">
    {props.cartItems.length === 1 ? <SingleItemPrice {...props} /> : <CartPriceList cartItems={props.cartItems} />}
    <div className="border-t app-border pt-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="ios-label mb-0">Desconto da venda</p>
        <p className="text-ios-footnote app-text-muted">Sobre o valor negociado.</p>
      </div>
      <button
        type="button"
        onClick={props.onOpenDiscount}
        aria-label="Definir desconto sobre o valor negociado"
        className="ios-button-secondary shrink-0 text-sm"
      >
        {props.discountAmount > 0 ? 'Alterar desconto' : 'Definir desconto'}
      </button>
    </div>
    <PriceNotes {...props} />
  </div>
);
