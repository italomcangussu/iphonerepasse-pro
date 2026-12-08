import { useState } from 'react';
import { useDisclosure } from '../../../hooks/useDisclosure';
import { useReceiptPrint } from '../../../hooks/useReceiptPrint';
import type { BusinessProfile, Customer, Sale } from '../../../types';
import { buildSaleReceiptData, toReceiptCustomer } from '../../../utils/receiptData';
import type { ReceiptPrintLayout } from '../../../utils/receiptPdf';

export type ReceiptToast = {
  success: (message: string) => unknown;
  error: (message: string) => unknown;
};

type ReceiptPrintingInput = {
  lastSale: Sale | null;
  /** Arma a impressão manual (⌘P, Compartilhar → Imprimir) para render o comprovante. */
  armManualPrint: boolean;
  businessProfile?: BusinessProfile | null;
  saleCustomer: Customer | null;
  sellerName?: string;
  toast: ReceiptToast;
};

/** Escolha do layout (80mm/A4) e impressão do comprovante da venda. */
export const useReceiptPrinting = (input: ReceiptPrintingInput) => {
  const { lastSale, armManualPrint, businessProfile, saleCustomer, sellerName, toast } = input;
  const printFormatModal = useDisclosure();
  const [receiptPrintLayout, setReceiptPrintLayout] = useState<ReceiptPrintLayout>('80mm');
  const { printReceipt, clearPrintLayout } = useReceiptPrint({
    armManualPrint,
    layout: receiptPrintLayout,
    logoUrl: businessProfile?.logoUrl
  });

  const handlePrintReceipt = () => {
    if (!lastSale) return;
    const receiptData = buildSaleReceiptData(lastSale, {
      businessProfile,
      customer: toReceiptCustomer(saleCustomer),
      sellerName: sellerName || 'Não identificado'
    });

    printFormatModal.close();
    // Sem `await` e sem `setTimeout`: a construção do PDF é síncrona e a entrega
    // precisa acontecer dentro do gesto do usuário para o Safari não recusar o
    // compartilhamento.
    void printReceipt(receiptData, receiptPrintLayout).catch(() => {
      toast.error('Não foi possível gerar o comprovante.');
    });
  };

  return {
    isPrintFormatModalOpen: printFormatModal.isOpen,
    closePrintFormatModal: printFormatModal.close,
    receiptPrintLayout,
    setReceiptPrintLayout,
    openPrintReceiptModal: () => {
      if (lastSale) printFormatModal.open();
    },
    handlePrintReceipt,
    resetPrinting: () => {
      printFormatModal.close();
      setReceiptPrintLayout('80mm');
      clearPrintLayout();
    }
  };
};
