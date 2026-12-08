import { useState } from 'react';
import type { Customer, Sale } from '../../../types';
import { normalizeWhatsAppPhone, sendReceiptWhatsApp } from '../../../utils/sendReceiptWhatsApp';
import { asWhatsAppSendError, type WhatsAppSendError } from '../../../utils/whatsappSendError';
import type { ReceiptToast } from './useReceiptPrinting';

type ReceiptWhatsAppInput = {
  lastSale: Sale | null;
  saleCustomer: Customer | null;
  sellerName?: string;
  /** Loja escolhida na venda; vale quando a venda devolvida não traz `storeId`. */
  selectedStore: string;
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<unknown>;
  onCustomerPhoneFixed: (customerId: string, phone: string) => void;
  toast: ReceiptToast;
};

type SendInput = {
  sale: Sale;
  customer: Customer;
  phone: string;
  sellerName?: string;
  fallbackStoreId: string;
};

/** Envia o comprovante A4 (capturado do DOM pelo id) ao telefone já normalizado. */
const sendSaleReceipt = ({ sale, customer, phone, sellerName, fallbackStoreId }: SendInput) =>
  sendReceiptWhatsApp({
    phone,
    storeId: sale.storeId || fallbackStoreId,
    saleId: sale.id,
    customerName: customer.name,
    sellerName,
    saleNumber: sale.saleNumber,
    elementId: 'receipt-content-a4'
  });

/**
 * Envio do comprovante pelo WhatsApp. Número sem WhatsApp: o operador corrige no
 * próprio aviso; salvamos no cadastro do cliente (senão o erro volta no próximo
 * envio) e reenviamos.
 */
export const useReceiptWhatsApp = (input: ReceiptWhatsAppInput) => {
  const { lastSale, saleCustomer, sellerName, selectedStore, updateCustomer, onCustomerPhoneFixed, toast } = input;
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const [whatsAppFailure, setWhatsAppFailure] = useState<WhatsAppSendError | null>(null);

  const deliverReceiptViaWhatsApp = async (customer: Customer, rawPhone: string) => {
    if (!lastSale) return;
    const phone = normalizeWhatsAppPhone(rawPhone);
    if (!phone) {
      setWhatsAppFailure(asWhatsAppSendError(new Error('Telefone inválido para envio via WhatsApp.')));
      return;
    }
    setIsSendingWhatsApp(true);
    try {
      await sendSaleReceipt({ sale: lastSale, customer, phone, sellerName, fallbackStoreId: selectedStore });
      setWhatsAppFailure(null);
      toast.success(`Comprovante enviado via WhatsApp para ${rawPhone}!`);
    } catch (err: unknown) {
      setWhatsAppFailure(asWhatsAppSendError(err, phone));
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  const handleSendWhatsApp = async () => {
    if (!saleCustomer?.phone) {
      toast.error('Cliente sem número de telefone cadastrado.');
      return;
    }
    await deliverReceiptViaWhatsApp(saleCustomer, saleCustomer.phone);
  };

  const handleFixPhoneAndResend = async (newPhone: string) => {
    if (!saleCustomer) return;
    setIsSendingWhatsApp(true);
    const saved = await updateCustomer(saleCustomer.id, { phone: newPhone }).then(() => true, () => false);
    setIsSendingWhatsApp(false);
    if (!saved) {
      toast.error('Não foi possível salvar o novo telefone. Tente de novo.');
      return;
    }
    onCustomerPhoneFixed(saleCustomer.id, newPhone);
    await deliverReceiptViaWhatsApp({ ...saleCustomer, phone: newPhone }, newPhone);
  };

  return {
    isSendingWhatsApp,
    whatsAppFailure,
    dismissWhatsAppFailure: () => setWhatsAppFailure(null),
    handleSendWhatsApp,
    handleFixPhoneAndResend,
    resetWhatsApp: () => { setWhatsAppFailure(null); setIsSendingWhatsApp(false); }
  };
};
