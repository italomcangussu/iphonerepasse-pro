import { useState } from 'react';
import type { BusinessProfile, Customer, Sale, Seller } from '../../../types';
import { useReceiptPrinting, type ReceiptToast } from './useReceiptPrinting';
import { useReceiptWhatsApp } from './useReceiptWhatsApp';

export type SaleReceiptDeliveryInput = {
  /** Etapa atual do PDV: a impressão manual só rende o comprovante na tela de sucesso. */
  step: 1 | 2 | 3;
  customers: Customer[];
  sellers: Seller[];
  businessProfile?: BusinessProfile | null;
  selectedStore: string;
  updateCustomer: (id: string, patch: Partial<Customer>) => Promise<unknown>;
  toast: ReceiptToast;
};

/**
 * O cadastro pode ainda não ter chegado ao contexto logo depois de criar o
 * cliente; o retrato tirado ao finalizar a venda cobre esse intervalo.
 */
const resolveSaleCustomer = (sale: Sale | null, customers: Customer[], snapshot: Customer | null): Customer | null => {
  if (!sale) return null;
  return customers.find((customer) => customer.id === sale.customerId) ||
    (snapshot?.id === sale.customerId ? snapshot : null);
};

/**
 * Venda recém-concluída e tudo o que a tela de sucesso faz com ela: imprimir o
 * comprovante (80mm/A4), enviar pelo WhatsApp, corrigir o telefone do cliente
 * e abrir o Repasse Care+.
 *
 * O `useReceiptPrint` mora aqui (e este hook é chamado pelo PDV desde a
 * montagem) para a logo já estar carregada quando o operador tocar em imprimir.
 */
export const useSaleReceiptDelivery = (input: SaleReceiptDeliveryInput) => {
  const { step, customers, sellers, businessProfile, selectedStore, updateCustomer, toast } = input;
  const [lastSale, setLastSale] = useState<Sale | null>(null);
  const [lastSaleCustomer, setLastSaleCustomer] = useState<Customer | null>(null);
  const [isCareModalOpen, setIsCareModalOpen] = useState(false);
  const saleCustomer = resolveSaleCustomer(lastSale, customers, lastSaleCustomer);
  const saleSeller = lastSale ? sellers.find((seller) => seller.id === lastSale.sellerId) : undefined;
  const sellerName = saleSeller?.name;

  const printing = useReceiptPrinting({
    lastSale, armManualPrint: step === 3 && Boolean(lastSale), businessProfile, saleCustomer, sellerName, toast
  });
  const whatsApp = useReceiptWhatsApp({
    lastSale,
    saleCustomer,
    sellerName,
    selectedStore,
    updateCustomer,
    onCustomerPhoneFixed: (customerId, phone) =>
      setLastSaleCustomer((prev) => (prev?.id === customerId ? { ...prev, phone } : prev)),
    toast
  });

  return {
    ...printing,
    ...whatsApp,
    lastSale,
    saleCustomer,
    saleSeller,
    showSale: (sale: Sale, customer: Customer | null) => {
      setLastSaleCustomer(customer);
      setLastSale(sale);
    },
    reset: () => {
      setLastSale(null);
      setLastSaleCustomer(null);
      printing.resetPrinting();
      whatsApp.resetWhatsApp();
    },
    isCareModalOpen,
    openCareModal: () => setIsCareModalOpen(true),
    closeCareModal: () => setIsCareModalOpen(false)
  };
};

export type SaleReceiptDelivery = ReturnType<typeof useSaleReceiptDelivery>;
