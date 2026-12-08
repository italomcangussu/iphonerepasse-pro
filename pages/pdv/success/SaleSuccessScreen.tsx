import React from 'react';
import { m, useReducedMotion } from 'framer-motion';
import { CheckCircle, MessageCircle, Printer, ShieldCheck } from 'lucide-react';
import CareContractModal from '../../../components/care/CareContractModal';
import { SaleCelebration } from '../../../components/motion';
import { iosSpring } from '../../../components/motion/transitions';
import WhatsAppSendFailure from '../../../components/WhatsAppSendFailure';
import type { BusinessProfile, Sale } from '../../../types';
import { formatSaleNumber } from '../../../utils/saleCode';
import { formatCurrency } from '../pdvFormat';
import { SaleReceiptPrintArea } from '../receipt/SaleReceiptPrintArea';
import { ReceiptPrintFormatModal } from './ReceiptPrintFormatModal';
import type { SaleReceiptDelivery } from './useSaleReceiptDelivery';

type SaleSuccessScreenProps = {
  sale: Sale;
  delivery: SaleReceiptDelivery;
  businessProfile?: BusinessProfile | null;
  onNewSale: () => void;
};

const EASE_OUT: [number, number, number, number] = [0.32, 0.72, 0, 1];

const describeSaleOutcome = (sale: Sale): string => {
  if (!(sale.clientPaymentAmount && sale.clientPaymentAmount > 0)) {
    return 'A venda foi registrada e o estoque atualizado.';
  }
  return sale.clientPaymentMode === 'immediate'
    ? `Venda registrada. R$ ${formatCurrency(sale.clientPaymentAmount)} pago ao cliente via ${sale.clientPaymentMethod}.`
    : `Venda registrada. R$ ${formatCurrency(sale.clientPaymentAmount)} lançado como dívida ativa.`;
};

/** Ícone de concluído, título, número da venda e o que aconteceu com o dinheiro. */
const SuccessHeadline: React.FC<{ sale: Sale; reducedMotion: boolean }> = ({ sale, reducedMotion }) => (
  <>
    <m.div
      initial={reducedMotion ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
      animate={reducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }}
      transition={reducedMotion ? { duration: 0.2 } : iosSpring}
      className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center text-white mb-4 shadow-ios-lg"
    >
      <CheckCircle size={40} />
    </m.div>
    <m.h2
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reducedMotion ? 0 : 0.12, duration: 0.32, ease: EASE_OUT }}
      className="text-ios-large font-bold app-text-primary flex items-center justify-center gap-2"
    >
      Venda Realizada!
    </m.h2>
    <p className="text-sm font-semibold font-mono text-brand-500 -mt-3">
      #{formatSaleNumber(sale)}
    </p>
    <m.p
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reducedMotion ? 0 : 0.18, duration: 0.32, ease: EASE_OUT }}
      className="text-ios-body app-text-muted"
    >
      {describeSaleOutcome(sale)}
    </m.p>
  </>
);

type SuccessActionsProps = {
  delivery: SaleReceiptDelivery;
  reducedMotion: boolean;
  onNewSale: () => void;
};

const SuccessActions: React.FC<SuccessActionsProps> = ({ delivery, reducedMotion, onNewSale }) => {
  const hasPhone = Boolean(delivery.saleCustomer?.phone);
  return (
    <m.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reducedMotion ? 0 : 0.26, duration: 0.34, ease: EASE_OUT }}
      className="flex flex-wrap justify-center gap-3 mt-8 no-print"
    >
      <button onClick={delivery.openPrintReceiptModal} className="ios-button-secondary flex items-center gap-2">
        <Printer size={20} />
        Imprimir Comprovante
      </button>
      <button
        onClick={delivery.handleSendWhatsApp}
        disabled={delivery.isSendingWhatsApp || !hasPhone}
        title={!hasPhone ? 'Cliente sem telefone cadastrado' : undefined}
        className="ios-button-secondary flex items-center gap-2 disabled:opacity-50"
      >
        <MessageCircle size={20} />
        {delivery.isSendingWhatsApp ? 'Enviando...' : 'Enviar via WhatsApp'}
      </button>
      <button onClick={delivery.openCareModal} className="ios-button-secondary flex items-center gap-2">
        <ShieldCheck size={20} />
        Repasse Care+
      </button>
      <button onClick={onNewSale} className="ios-button-primary">
        Nova Venda
      </button>
    </m.div>
  );
};

/** Tela "Venda Realizada!": ações do comprovante e os templates de impressão. */
export const SaleSuccessScreen: React.FC<SaleSuccessScreenProps> = ({ sale, delivery, businessProfile, onNewSale }) => {
  const reducedMotion = Boolean(useReducedMotion());
  const { saleCustomer, whatsAppFailure } = delivery;
  return (
    <div className="relative flex flex-col items-center justify-center h-full text-center space-y-6">
      <div className="screen-only flex flex-col items-center justify-center text-center space-y-6">
        <SaleCelebration show={!!sale} />
        <SuccessHeadline sale={sale} reducedMotion={reducedMotion} />
        <SuccessActions delivery={delivery} reducedMotion={reducedMotion} onNewSale={onNewSale} />

        <CareContractModal open={delivery.isCareModalOpen} onClose={delivery.closeCareModal} sale={sale} />

        {whatsAppFailure && (
          <div className="no-print w-full max-w-md px-4">
            <WhatsAppSendFailure
              title="Comprovante não enviado"
              error={whatsAppFailure}
              phone={saleCustomer?.phone}
              busy={delivery.isSendingWhatsApp}
              onRetry={delivery.handleSendWhatsApp}
              onFixPhone={delivery.handleFixPhoneAndResend}
              onDismiss={delivery.dismissWhatsAppFailure}
            />
          </div>
        )}
      </div>

      <SaleReceiptPrintArea
        sale={sale}
        businessProfile={businessProfile}
        customer={saleCustomer}
        sellerName={delivery.saleSeller?.name}
      />

      <ReceiptPrintFormatModal
        open={delivery.isPrintFormatModalOpen}
        onClose={delivery.closePrintFormatModal}
        layout={delivery.receiptPrintLayout}
        onLayoutChange={delivery.setReceiptPrintLayout}
        onPrint={delivery.handlePrintReceipt}
      />
    </div>
  );
};
