import React from 'react';
import { createPortal } from 'react-dom';
import { SaleReceipt80mm } from './SaleReceipt80mm';
import { SaleReceiptA4 } from './SaleReceiptA4';
import { buildSaleReceiptModel, type SaleReceiptSource } from './saleReceiptModel';

/**
 * Comprovantes 80mm e A4 da venda, escondidos na tela e mostrados só na
 * impressão. Ficam no body (portal) porque o CSS de impressão esconde o resto
 * da página; o envio por WhatsApp captura o A4 pelo id `receipt-content-a4`.
 */
export const SaleReceiptPrintArea: React.FC<SaleReceiptSource> = (source) => {
  const receipt = buildSaleReceiptModel(source);
  return createPortal(
    <>
      <SaleReceipt80mm receipt={receipt} />
      <SaleReceiptA4 receipt={receipt} />
    </>,
    document.body
  );
};
