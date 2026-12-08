import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDisclosure } from '../hooks/useDisclosure';
import { useReducedMotion } from 'framer-motion';
import { useData } from '../services/dataContext';
import { StockStatus, StockItem, PaymentMethod, Condition, FinancialAccount } from '../types';
import { AddCustomerModal } from '../components/AddCustomerModal';
import { AddSellerModal } from '../components/AddSellerModal';
import { StockFormModal } from '../components/StockFormModal';
import { useToast } from '../components/ui/ToastProvider';
import { useAsyncHandler } from '../hooks/useAsyncHandler';
import { newId } from '../utils/id';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../contexts/PermissionsContext';
import { trackUxEvent } from '../services/telemetry';
import { calculateCardCharge, getCardRate } from '../utils/cardFees';
import { ACCOUNT_BANK } from '../utils/financialAccounts';
import { roundCurrency, type DiscountInputType } from '../utils/pdvPricing';
import { formatDecimalBRL, maskDecimalInput, parseDecimalBRL } from '../utils/inputMasks';
import {
  isReservationTradeInIncomplete,
  keepActiveReservationTradeIns,
  tradeInFormPrefill,
  upsertTradeIn,
  withoutReservationTradeIns,
  type PdvTradeInItem
} from './pdv/reservationTradeIns';
import { buildSalePayload, type ClientRefundMethod } from './pdv/buildSalePayload';
import {
  calculatePdvTotals,
  type StoreWarrantyDays,
  type WarrantyDaysByItem
} from './pdv/pdvCalculations';
import {
  clearPdvDraft,
  readPdvDraft,
  sanitizeReservationDepositPayments,
  writePdvDraft,
  type PdvDraft,
  type ProductConditionFilter
} from './pdv/pdvDraft';
import { formatCurrency } from './pdv/pdvFormat';
import { SaleSuccessScreen } from './pdv/success/SaleSuccessScreen';
import { useSaleReceiptDelivery } from './pdv/success/useSaleReceiptDelivery';
import { buildProductOptions } from './pdv/cart/productOptions';
import { PdvStepNav } from './pdv/steps/PdvStepNav';
import { PdvNotices } from './pdv/steps/PdvNotices';
import { SaleParticipantsCard } from './pdv/steps/SaleParticipantsCard';
import { StepActionsBar } from './pdv/steps/StepActionsBar';
import { FinishSalePanel } from './pdv/summary/FinishSalePanel';
import { PaidTotals, SummaryTotals } from './pdv/summary/SummaryTotals';
import { ProductCartCard } from './pdv/cart/ProductCartCard';
import { StoreWarrantyCard } from './pdv/cart/StoreWarrantyCard';
import { TradeInCard } from './pdv/cart/TradeInCard';
import { CompletionChecklist } from './pdv/summary/CompletionChecklist';
import {
  applyDraftRestoreValues,
  hasUserEditedBeforeDraftRestore,
  planDraftRestore,
  type DraftRestoreSetters
} from './pdv/draftRestorePlan';
import { ClientRefundPanel } from './pdv/summary/ClientRefundPanel';
import { NegotiationPanel } from './pdv/summary/NegotiationPanel';
import { PaymentMethodsSection } from './pdv/summary/PaymentMethodsSection';
import { getFinishButtonLabel } from './pdv/summary/finishButtonLabel';
import type { ClientPaymentMode } from './pdv/summary/clientRefund';
import { DuplicateImeiModal } from './pdv/DuplicateImeiModal';
import { DiscountModal } from './pdv/payment/DiscountModal';
import { CardPaymentModal } from './pdv/payment/CardPaymentModal';
import { BasicPaymentModal, DebitCardPaymentModal, DebtPaymentModal } from './pdv/payment/SimplePaymentModals';
import {
  emptyBasicPaymentForm,
  emptyCardPaymentForm,
  emptyDebitCardPaymentForm,
  emptyDebtPaymentForm,
  type BasicPaymentForm,
  type BasicPaymentType,
  type CardPaymentForm,
  type DebitCardPaymentForm,
  type DebtPaymentForm
} from './pdv/payment/paymentForms';


type FieldErrors = {
  store?: string;
  seller?: string;
  client?: string;
  product?: string;
  payment?: string;
  pricing?: string;
};

const toCurrencyInput = (value: number): string => formatDecimalBRL(roundCurrency(value), 2);
const isPositivePriceInput = (input: string): boolean => {
  const parsed = parseDecimalBRL(input);
  return input.trim() !== '' && Number.isFinite(parsed) && parsed > 0;
};

const PDV: React.FC = () => {
  const { stock, customers, sellers, stores = [], addSale, updateCustomer, removeStockItem, businessProfile, cardFeeSettings } = useData();
  const { role } = useAuth();
  const canAddSeller = usePermissions().can('sellers', 'editable');
  const toast = useToast();
  const run = useAsyncHandler();
  const reducedMotion = useReducedMotion();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedStore, setSelectedStore] = useState('');
  const [selectedSeller, setSelectedSeller] = useState('');
  const [selectedClient, setSelectedClient] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [originalSaleId, setOriginalSaleId] = useState<string | null>(null);
  const [originalSaleDate, setOriginalSaleDate] = useState<string | null>(null);
  const draftLoadedRef = useRef(false);
  const pendingDraftRef = useRef<PdvDraft | null>(null);
  const draftConsumedRef = useRef(false);

  // Modal states
  const { isOpen: isCustomerModalOpen, open: openCustomerModal, close: closeCustomerModal } = useDisclosure();
  const { isOpen: isSellerModalOpen, open: openSellerModal, close: closeSellerModal } = useDisclosure();
  const { isOpen: isTradeInModalOpen, open: openTradeInModal, close: closeTradeInModal } = useDisclosure();
  const [selectedProduct, setSelectedProduct] = useState<StockItem | null>(null);
  const [cartItems, setCartItems] = useState<StockItem[]>([]);
  const [duplicateImeiItems, setDuplicateImeiItems] = useState<StockItem[]>([]);
  const [productConditionFilter, setProductConditionFilter] = useState<ProductConditionFilter>(Condition.USED);
  const [storeWarrantyDays, setStoreWarrantyDays] = useState<StoreWarrantyDays>(90);
  const [itemWarrantyDays, setItemWarrantyDays] = useState<WarrantyDaysByItem>({});
  const [tradeInItems, setTradeInItems] = useState<PdvTradeInItem[]>([]);
  const [tradeInPrefill, setTradeInPrefill] = useState<Partial<StockItem> | undefined>();
  const [negotiatedPrice, setNegotiatedPrice] = useState(0);
  const [negotiatedPriceInput, setNegotiatedPriceInput] = useState('');
  const [discountConfig, setDiscountConfig] = useState<{ type: DiscountInputType; value: number }>({
    type: 'amount',
    value: 0
  });
  const { isOpen: isDiscountModalOpen, open: openDiscountModal, close: closeDiscountModal } = useDisclosure();
  const [discountDraftType, setDiscountDraftType] = useState<DiscountInputType>('amount');
  const [discountDraftValue, setDiscountDraftValue] = useState('');
  const [payments, setPayments] = useState<PaymentMethod[]>([]);
  const [commissionInput, setCommissionInput] = useState('50,00');
  const commission = parseDecimalBRL(commissionInput);
  const setCommission = (val: number | string) => {
    setCommissionInput(typeof val === 'number' ? formatDecimalBRL(val) : maskDecimalInput(val));
  };
  const [isFinishingSale, setIsFinishingSale] = useState(false);
  const finishSaleInFlightRef = useRef(false);
  const pendingSaleIdRef = useRef<string | null>(null);
  const receiptDelivery = useSaleReceiptDelivery({
    step,
    customers,
    sellers,
    businessProfile,
    selectedStore,
    updateCustomer,
    toast
  });
  const { lastSale } = receiptDelivery;

  const { isOpen: isBasicPaymentModalOpen, open: openBasicPaymentModal, close: closeBasicPaymentModal } = useDisclosure();
  const [basicPaymentType, setBasicPaymentType] = useState<BasicPaymentType>('Pix');
  const [basicPaymentForm, setBasicPaymentForm] = useState<BasicPaymentForm>(emptyBasicPaymentForm);

  const { isOpen: isCardPaymentModalOpen, open: openCardPaymentModal, close: closeCardPaymentModal } = useDisclosure();
  const [cardPaymentForm, setCardPaymentForm] = useState<CardPaymentForm>(emptyCardPaymentForm);

  const { isOpen: isDebitCardPaymentModalOpen, open: openDebitCardPaymentModal, close: closeDebitCardPaymentModal } = useDisclosure();
  const [debitCardPaymentForm, setDebitCardPaymentForm] = useState<DebitCardPaymentForm>(emptyDebitCardPaymentForm);

  const { isOpen: isDebtPaymentModalOpen, open: openDebtPaymentModal, close: closeDebtPaymentModal } = useDisclosure();
  const [debtPaymentForm, setDebtPaymentForm] = useState<DebtPaymentForm>(emptyDebtPaymentForm);

  // Trade-in superior: loja paga diferença ao cliente
  const [clientPaymentMode, setClientPaymentMode] = useState<ClientPaymentMode>('immediate');
  const [clientPaymentAccount, setClientPaymentAccount] = useState<FinancialAccount>(ACCOUNT_BANK);
  const [clientPaymentMethod, setClientPaymentMethod] = useState<ClientRefundMethod>('Pix');
  const [clientPaymentNotes, setClientPaymentNotes] = useState('');
  const [clientPaymentDueDate, setClientPaymentDueDate] = useState('');
  const [hasDraftInStorage, setHasDraftInStorage] = useState(false);

  useEffect(() => {
    const draft = readPdvDraft(window.localStorage);
    pendingDraftRef.current = draft;
    if (draft) {
      setHasDraftInStorage(true);
    }
  }, []);

  const draftRestoreSetters: DraftRestoreSetters = {
    selectedStore: setSelectedStore,
    selectedSeller: setSelectedSeller,
    selectedClient: setSelectedClient,
    productConditionFilter: setProductConditionFilter,
    storeWarrantyDays: setStoreWarrantyDays,
    itemWarrantyDays: setItemWarrantyDays,
    payments: setPayments,
    commission: setCommission,
    cartItems: setCartItems,
    originalSaleId: setOriginalSaleId,
    originalSaleDate: setOriginalSaleDate,
    tradeInItems: setTradeInItems,
    clientPaymentMode: setClientPaymentMode,
    clientPaymentAccount: setClientPaymentAccount,
    clientPaymentMethod: setClientPaymentMethod,
    clientPaymentNotes: setClientPaymentNotes,
    clientPaymentDueDate: setClientPaymentDueDate,
    discountConfig: setDiscountConfig,
    negotiatedPrice: (price) => {
      setNegotiatedPriceInput(toCurrencyInput(price));
      setNegotiatedPrice(price);
    }
  };

  useEffect(() => {
    const draft = pendingDraftRef.current;
    if (!draft || draftConsumedRef.current) return;

    const userEditedBeforeDraftRestore = hasUserEditedBeforeDraftRestore({
      step,
      selectedStore,
      selectedSeller,
      selectedClient,
      hasSelectedProduct: !!selectedProduct,
      cartCount: cartItems.length,
      paymentCount: payments.length,
      tradeInCount: tradeInItems.length,
      negotiatedPriceInput
    });
    if (userEditedBeforeDraftRestore) {
      draftConsumedRef.current = true;
      pendingDraftRef.current = null;
      return;
    }

    try {
      const plan = planDraftRestore(draft, stock);
      if (plan.status === 'wait') return;
      draftConsumedRef.current = true;
      pendingDraftRef.current = null;
      // Sem valor negociado válido (ou com aparelho fora do estoque), o efeito
      // do carrinho preenche com o preço de tabela: o campo nunca abre vazio.
      if (plan.draftLoaded !== undefined) draftLoadedRef.current = plan.draftLoaded;
      applyDraftRestoreValues(plan.values, draftRestoreSetters);
      plan.warnings.forEach((warning) => toast.error(warning));
    } catch {
      // Ignore malformed draft payload.
      draftConsumedRef.current = true;
      pendingDraftRef.current = null;
    }
  }, [stock]);

  useEffect(() => {
    if (!selectedStore) return;
    if (selectedProduct && selectedProduct.storeId !== selectedStore) {
      setSelectedProduct(null);
    }
    if (cartItems.some((item) => item.storeId !== selectedStore)) {
      setCartItems([]);
      setPayments([]);
      setTradeInItems((prev) => keepActiveReservationTradeIns(prev, []));
      setFieldErrors((prev) => ({ ...prev, product: undefined, payment: undefined }));
    }
  }, [cartItems, selectedProduct, selectedStore]);

  useEffect(() => {
    if (step === 3 && cartItems.length === 0) {
      setStep(2);
    }
  }, [step, cartItems.length]);

  // No iPhone tocar num botão não tira o foco do campo, então o onBlur que
  // repõe o valor pode não rodar antes da troca de etapa. Ao abrir o
  // pagamento, o campo nunca fica vazio: usa o último valor válido ou a tabela.
  useEffect(() => {
    if (step !== 3 || cartItems.length !== 1) return;
    if (isPositivePriceInput(negotiatedPriceInput)) return;
    const fallbackPrice = negotiatedPrice > 0 ? negotiatedPrice : roundCurrency(Number(cartItems[0].sellPrice || 0));
    setNegotiatedPrice(fallbackPrice);
    setNegotiatedPriceInput(toCurrencyInput(fallbackPrice));
    // Sem negotiatedPriceInput nas dependências: não pode reagir à digitação.
  }, [step, cartItems]);

  useEffect(() => {
    if (cartItems.length === 0) {
      draftLoadedRef.current = false;
      setNegotiatedPrice(0);
      setNegotiatedPriceInput('');
      setDiscountConfig({ type: 'amount', value: 0 });
      setStoreWarrantyDays(90);
      setItemWarrantyDays({});
      setFieldErrors((prev) => ({ ...prev, pricing: undefined }));
      return;
    }

    if (draftLoadedRef.current) {
      draftLoadedRef.current = false;
    } else {
      const nextSubtotal = roundCurrency(cartItems.reduce((acc, item) => acc + Number(item.sellPrice || 0), 0));
      setNegotiatedPrice(nextSubtotal);
      setNegotiatedPriceInput(toCurrencyInput(nextSubtotal));
      setDiscountConfig({ type: 'amount', value: 0 });
    }
    if (cartItems.some((item) => item.condition === Condition.USED)) {
      setStoreWarrantyDays(90);
    }
    setItemWarrantyDays((prev) => {
      const next: WarrantyDaysByItem = {};
      cartItems.forEach((item) => {
        if (item.condition === Condition.USED) {
          next[item.id] = prev[item.id] || storeWarrantyDays || 90;
        }
      });
      return next;
    });
    setFieldErrors((prev) => ({ ...prev, pricing: undefined }));
  }, [cartItems, storeWarrantyDays]);

  const availableStock = useMemo(
    () => stock.filter((item) => item.status === StockStatus.AVAILABLE && item.storeId === selectedStore),
    [stock, selectedStore]
  );
  const filteredProductStock = useMemo(
    () => availableStock.filter((item) => item.condition === productConditionFilter),
    [availableStock, productConditionFilter]
  );
  const productOptions = useMemo(
    () => buildProductOptions(filteredProductStock, cartItems),
    [cartItems, filteredProductStock]
  );

  const handleSelectProduct = (productId: string) => {
    const product = filteredProductStock.find((item) => item.id === productId) || null;
    setSelectedProduct(product);
    setFieldErrors((prev) => ({ ...prev, product: undefined }));
  };

  const activeStockStatuses = new Set([StockStatus.AVAILABLE, StockStatus.PREPARATION, StockStatus.RESERVED]);
  const findDuplicateImeiItems = (product: StockItem): StockItem[] => {
    const imei = (product.imei || '').trim();
    if (!imei) return [];
    return stock.filter((item) =>
      item.imei?.trim() === imei &&
      activeStockStatuses.has(item.status) &&
      item.id !== product.id
    );
  };

  const handleAddSelectedProductToCart = () => {
    if (!selectedProduct) return;
    if (cartItems.some((item) => item.id === selectedProduct.id)) {
      toast.error('Este aparelho já está no carrinho.');
      return;
    }
    const duplicates = findDuplicateImeiItems(selectedProduct);
    if (duplicates.length > 0) {
      setDuplicateImeiItems([selectedProduct, ...duplicates]);
      return;
    }
    setCartItems((prev) => [...prev, selectedProduct]);
    setSelectedProduct(null);
    // Os pagamentos comuns deixam de ser válidos quando o carrinho muda,
    // mas o sinal é dinheiro já recebido e precisa seguir vinculado à venda.
    setPayments((currentPayments) => currentPayments.filter(
      (payment) => payment.source === 'reservation_deposit'
    ));
    setFieldErrors((prev) => ({ ...prev, product: undefined, payment: undefined }));
  };

  // O carrinho guarda um snapshot do item; a reserva pode ter mudado ou sido
  // liberada depois (outra aba/dispositivo), então vale o estoque atual.
  const liveCartItems = cartItems.map((item) => stock.find((current) => current.id === item.id) || item);

  const handleRemoveCartItem = (stockItemId: string) => {
    const reservationId = cartItems.find((item) => item.id === stockItemId)?.reservation?.id;
    setCartItems((prev) => prev.filter((item) => item.id !== stockItemId));
    setPayments((currentPayments) => currentPayments.filter((payment) => (
      payment.source === 'reservation_deposit' && payment.reservationId !== reservationId
    )));
    setTradeInItems((prev) => withoutReservationTradeIns(prev, reservationId));
    setFieldErrors((prev) => ({ ...prev, payment: undefined }));
  };

  const handleDeleteDuplicateItem = async (stockItemId: string) => {
    const duplicate = duplicateImeiItems.find((item) => item.id === stockItemId);
    if (!duplicate) return;
    const confirmed = await toast.confirm({
      title: 'Excluir registro duplicado',
      description: `Excluir o registro ${duplicate.model} IMEI/Serial ${duplicate.imei || '-'} removerá este aparelho do estoque. Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir registro',
      variant: 'danger',
    });
    if (!confirmed) return;
    await run(async () => {
      await removeStockItem(stockItemId);
      setDuplicateImeiItems((prev) => prev.filter((item) => item.id !== stockItemId));
      toast.success('Registro duplicado excluído.');
    }, 'Não foi possível excluir o registro duplicado.');
  };

  const handleProductConditionFilterChange = (condition: ProductConditionFilter) => {
    setProductConditionFilter(condition);
    setFieldErrors((prev) => ({ ...prev, product: undefined }));
    if (selectedProduct && selectedProduct.condition !== condition) {
      setSelectedProduct(null);
      setPayments([]);
    }
  };

  const {
    originalSubtotal,
    negotiatedSubtotal,
    tradeInValue,
    discountAmount,
    discountPercent,
    clientOwedAmount,
    totalToPay,
    totalPaidNet,
    cardSurchargeTotal,
    totalPaidByCustomer,
    remaining,
    isPaymentBalanced,
    hasPaymentPending,
    hasPaymentOverage,
    hasNegotiatedPriceChange
  } = calculatePdvTotals({
    cartItems,
    tradeInItems,
    payments,
    // The draft/cart effect populates the editable input after React renders.
    // Until then, calculate from the item list price rather than rendering R$ 0.
    negotiatedPrice: negotiatedPrice > 0
      ? negotiatedPrice
      : roundCurrency(cartItems.reduce((acc, item) => acc + Number(item.sellPrice || 0), 0)),
    discountConfig
  });
  const discountPercentSuffix = discountConfig.type === 'percent' && discountPercent !== null ? ` (${discountPercent.toFixed(2)}%)` : '';
  const isClientPaymentFormValid =
    clientOwedAmount <= 0 ||
    clientPaymentMode === 'payable_debt' ||
    (clientPaymentMode === 'immediate' && !!clientPaymentAccount && !!clientPaymentMethod);
  const canFinish = isPaymentBalanced && cartItems.length > 0 && !!selectedClient && !!selectedSeller && !!selectedStore && isClientPaymentFormValid;
  useEffect(() => {
    if (clientOwedAmount > 0 && payments.length > 0) {
      setPayments([]);
    }
  }, [clientOwedAmount]);

  useEffect(() => {
    if (hasPaymentOverage) {
      setFieldErrors((prev) => ({ ...prev, payment: 'Pagamento excede o total da venda.' }));
      return;
    }

    setFieldErrors((prev) =>
      prev.payment === 'Pagamento excede o total da venda.'
        ? { ...prev, payment: undefined }
        : prev
    );
  }, [hasPaymentOverage]);

  const handleAddPayment = (payment: PaymentMethod) => {
    if (payment.amount <= 0) return;
    setPayments([...payments, payment]);
    setFieldErrors((prev) => ({ ...prev, payment: undefined }));
    trackUxEvent({
      name: 'pdv_payment_added',
      screen: 'PDV',
      role: role || undefined,
      metadata: { type: payment.type, amount: payment.amount },
      ts: new Date().toISOString()
    });
  };

  const openTradeInForm = (prefill?: Partial<StockItem>) => {
    setTradeInPrefill(prefill);
    openTradeInModal();
  };

  const addTradeInItem = (item: StockItem) => {
    if (!Number(item.purchasePrice) || Number(item.purchasePrice) <= 0) {
      toast.error('Valor recebido da troca deve ser maior que zero.');
      return false;
    }

    setTradeInItems((prev) => upsertTradeIn(prev, item));
    closeTradeInModal();
    return true;
  };

  const handleNegotiatedPriceChange = (value: string) => {
    const masked = maskDecimalInput(value);
    setNegotiatedPriceInput(masked);
    const parsed = parseDecimalBRL(masked);
    // Durante a edição o input pode ficar vazio ou com zero momentaneamente.
    // Mantemos o último preço válido para o resumo nunca simular uma venda grátis.
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    setNegotiatedPrice(roundCurrency(parsed));
    setFieldErrors((prev) => ({ ...prev, pricing: undefined, payment: undefined }));
  };

  const handleNegotiatedPriceBlur = () => {
    if (cartItems.length !== 1) return;

    if (!isPositivePriceInput(negotiatedPriceInput)) {
      // Campo esvaziado ou valor inválido: volta ao preço de tabela em vez de
      // deixar a venda zerada.
      const originalPrice = roundCurrency(Number(cartItems[0].sellPrice || 0));
      setNegotiatedPrice(originalPrice);
      setNegotiatedPriceInput(toCurrencyInput(originalPrice));
      setFieldErrors((prev) => ({ ...prev, pricing: undefined }));
      return;
    }

    const normalized = roundCurrency(parseDecimalBRL(negotiatedPriceInput));
    setNegotiatedPrice(normalized);
    setNegotiatedPriceInput(toCurrencyInput(normalized));
    setFieldErrors((prev) => ({ ...prev, pricing: undefined }));

    if (Math.abs(normalized - roundCurrency(cartItems[0].sellPrice)) > 0.009) {
      trackUxEvent({
        name: 'pdv_price_overridden',
        screen: 'PDV',
        role: role || undefined,
        metadata: {
          original: roundCurrency(cartItems[0].sellPrice),
          negotiated: normalized
        },
        ts: new Date().toISOString()
      });
    }
  };

  const handleOpenDiscountModal = () => {
    setDiscountDraftType(discountConfig.type);
    setDiscountDraftValue(discountConfig.value > 0 ? String(discountConfig.value) : '');
    openDiscountModal();
    trackUxEvent({
      name: 'pdv_discount_modal_opened',
      screen: 'PDV',
      role: role || undefined,
      ts: new Date().toISOString()
    });
  };

  const handleApplyDiscount = () => {
    if (cartItems.length === 0) {
      closeDiscountModal();
      return;
    }

    const parsed = parseDecimalBRL(discountDraftValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      toast.error('Informe um desconto válido.');
      return;
    }

    if (discountDraftType === 'percent' && parsed > 100) {
      toast.error('O desconto percentual deve ficar entre 0 e 100.');
      return;
    }

    if (discountDraftType === 'amount' && parsed > negotiatedSubtotal) {
      toast.error('O desconto em R$ não pode ser maior que o valor negociado.');
      return;
    }

    const normalizedValue = roundCurrency(parsed);
    setDiscountConfig({
      type: discountDraftType,
      value: normalizedValue
    });
    setFieldErrors((prev) => ({ ...prev, payment: undefined }));
    closeDiscountModal();
    trackUxEvent({
      name: 'pdv_discount_applied',
      screen: 'PDV',
      role: role || undefined,
      metadata: {
        type: discountDraftType,
        value: normalizedValue,
        amount: discountDraftType === 'percent'
          ? roundCurrency(negotiatedSubtotal * (normalizedValue / 100))
          : normalizedValue
      },
      ts: new Date().toISOString()
    });
  };

  const goToStep = (nextStep: 1 | 2 | 3) => {
    if (nextStep === 2 && (!selectedStore || !selectedSeller)) {
      setFieldErrors((prev) => ({
        ...prev,
        store: !selectedStore ? 'Selecione uma loja.' : undefined,
        seller: !selectedSeller ? 'Selecione um vendedor.' : undefined,
        client: undefined
      }));
      toast.error(!selectedStore ? 'Selecione uma loja antes de avançar.' : 'Selecione um vendedor antes de avançar.');
      return;
    }

    if (nextStep === 3 && (!selectedClient || cartItems.length === 0)) {
      setFieldErrors((prev) => ({
        ...prev,
        product: cartItems.length === 0 ? 'Adicione ao menos um aparelho ao carrinho.' : undefined,
        client: !selectedClient ? 'Selecione um cliente para continuar.' : undefined,
      }));
      if (!selectedClient && cartItems.length === 0) {
        toast.error('Selecione um cliente e adicione ao menos um aparelho ao carrinho.');
      } else if (!selectedClient) {
        toast.error('Selecione um cliente antes de avançar para o pagamento.');
      } else {
        toast.error('Adicione ao menos um aparelho ao carrinho antes de avançar.');
      }
      return;
    }

    setStep(nextStep);
    // <main> owns the scroll on every breakpoint (the app shell is height-locked
    // with internal scroll); window.scrollTo stays as a harmless no-op fallback.
    const mainEl = document.querySelector<HTMLElement>('main');
    if (mainEl) mainEl.scrollTop = 0;
    window.scrollTo(0, 0);
    trackUxEvent({
      name: 'pdv_step_completed',
      screen: 'PDV',
      role: role || undefined,
      metadata: { step: nextStep, itemsCount: cartItems.length, tradeInsCount: tradeInItems.length },
      ts: new Date().toISOString()
    });
  };

  const handleBackStep = () => {
    if (step === 1) return;
    setStep((prev) => (prev - 1) as 1 | 2 | 3);
  };

  const handleSaveDraft = () => {
    const draft = {
      selectedStore,
      selectedSeller,
      selectedClient,
      selectedProductId: cartItems[0]?.id,
      cartItemIds: cartItems.map((item) => item.id),
      productConditionFilter,
      storeWarrantyDays,
      itemWarrantyDays,
      payments,
      commission,
      originalSaleDate,
      originalSaleId,
      draftTradeIns: tradeInItems,
      discountConfig,
      negotiatedPriceInput,
      clientPaymentMode,
      clientPaymentAccount,
      clientPaymentMethod,
      clientPaymentNotes,
      clientPaymentDueDate
    };
    writePdvDraft(window.localStorage, draft);
    setHasDraftInStorage(true);
    toast.success('Rascunho salvo.');
  };

  const handleDiscardDraft = () => {
    resetSaleFlow();
    toast.info('Rascunho descartado.');
  };

  const handleSelectPaymentType = (type: PaymentMethod['type']) => {
    if (!hasPaymentPending) return;

    if (type === 'Devedor') {
      if (!selectedClient) {
        toast.error('Selecione um cliente antes de usar Devedor.');
        return;
      }
      setDebtPaymentForm(emptyDebtPaymentForm());
      openDebtPaymentModal();
      return;
    }

    if (type === 'Cartão') {
      setCardPaymentForm({
        netAmount: remaining.toFixed(2),
        account: ACCOUNT_BANK,
        brand: 'visa_master',
        selectedInstallments: 1
      });
      openCardPaymentModal();
      return;
    }

    if (type === 'Cartão Débito') {
      setDebitCardPaymentForm({
        netAmount: remaining.toFixed(2),
        account: ACCOUNT_BANK
      });
      openDebitCardPaymentModal();
      return;
    }

    setBasicPaymentType(type as BasicPaymentType);
    setBasicPaymentForm({
      amount: remaining.toFixed(2),
      account: ACCOUNT_BANK
    });
    openBasicPaymentModal();
  };

  const handleConfirmDebtPayment = () => {
    if (!hasPaymentPending) {
      closeDebtPaymentModal();
      return;
    }

    const installmentsTotal = Math.max(1, Math.floor(Number(debtPaymentForm.installmentsTotal || 1)));
    if (!Number.isFinite(installmentsTotal) || installmentsTotal < 1) {
      toast.error('Informe ao menos 1 parcela.');
      return;
    }

    handleAddPayment({
      type: 'Devedor',
      amount: remaining,
      debtDueDate: debtPaymentForm.dueDate || undefined,
      debtInstallments: installmentsTotal,
      debtNotes: debtPaymentForm.notes.trim() || undefined
    });
    closeDebtPaymentModal();
  };

  const removePayment = (index: number) => {
    setPayments(payments.filter((_, i) => i !== index));
  };

  const handleConfirmBasicPayment = () => {
    const amount = parseDecimalBRL(basicPaymentForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Informe um valor válido.');
      return;
    }
    if (amount > remaining) {
      toast.error('O valor não pode ser maior que o restante.');
      return;
    }

    handleAddPayment({
      type: basicPaymentType,
      amount: Number(amount.toFixed(2)),
      account: basicPaymentForm.account
    });
    closeBasicPaymentModal();
  };

  const handleConfirmCardPayment = () => {
    const netAmount = parseDecimalBRL(cardPaymentForm.netAmount);
    if (!Number.isFinite(netAmount) || netAmount <= 0) {
      toast.error('Informe um valor líquido válido.');
      return;
    }
    if (netAmount > remaining) {
      toast.error('O valor líquido do cartão não pode ser maior que o restante.');
      return;
    }

    const rate = getCardRate(cardFeeSettings, cardPaymentForm.brand, cardPaymentForm.selectedInstallments);
    const charge = calculateCardCharge(netAmount, rate, cardPaymentForm.selectedInstallments);

    handleAddPayment({
      type: 'Cartão',
      amount: charge.netAmount,
      account: cardPaymentForm.account,
      installments: charge.installments,
      cardBrand: cardPaymentForm.brand,
      customerAmount: charge.customerAmount,
      feeRate: charge.feeRate,
      feeAmount: charge.feeAmount
    });
    closeCardPaymentModal();
  };

  const handleConfirmDebitCardPayment = () => {
    const netAmount = parseDecimalBRL(debitCardPaymentForm.netAmount);
    if (!Number.isFinite(netAmount) || netAmount <= 0) {
      toast.error('Informe um valor líquido válido.');
      return;
    }
    if (netAmount > remaining) {
      toast.error('O valor líquido do débito não pode ser maior que o restante.');
      return;
    }

    const charge = calculateCardCharge(netAmount, cardFeeSettings.debitRate, 1);

    handleAddPayment({
      type: 'Cartão Débito',
      amount: charge.netAmount,
      account: debitCardPaymentForm.account,
      customerAmount: charge.customerAmount,
      feeRate: charge.feeRate,
      feeAmount: charge.feeAmount
    });
    closeDebitCardPaymentModal();
  };

  const handleFinishSale = async () => {
    if (isFinishingSale || finishSaleInFlightRef.current) return;

    if (step !== 3) {
      toast.error('Conclua as etapas antes de finalizar a venda.');
      return;
    }
    if (!selectedSeller) {
      setFieldErrors((prev) => ({ ...prev, seller: 'Selecione um vendedor.' }));
      toast.error('Selecione um vendedor.');
      return;
    }
    if (!selectedStore) {
      setFieldErrors((prev) => ({ ...prev, store: 'Selecione uma loja.' }));
      toast.error('Selecione uma loja.');
      return;
    }
    if (!selectedClient) {
      setFieldErrors((prev) => ({ ...prev, client: 'Selecione um cliente.' }));
      toast.error('Selecione um cliente.');
      return;
    }
    if (cartItems.length === 0) {
      setFieldErrors((prev) => ({ ...prev, product: 'Selecione um produto.' }));
      toast.error('Selecione ao menos um produto.');
      return;
    }
    const missingReservationDeposit = liveCartItems.find((item) => {
      const reservation = item.reservation;
      return reservation?.status === 'active' &&
        (reservation.depositAmount || 0) > 0 &&
        !!reservation.depositTransactionId &&
        !payments.some((payment) => (
          payment.source === 'reservation_deposit' &&
          payment.reservationId === reservation.id &&
          payment.reservationDepositTransactionId === reservation.depositTransactionId
        ));
    });
    if (missingReservationDeposit) {
      setFieldErrors((prev) => ({ ...prev, payment: 'Inclua o sinal já pago da reserva.' }));
      toast.error('Inclua o sinal já pago da reserva antes de finalizar a venda.');
      return;
    }
    // Guarda simétrica: o sinal pode ter sido estornado/retido (reserva liberada)
    // depois que ele entrou na venda — lançá-lo criaria um pagamento fantasma.
    const { removed: staleReservationDeposits } = sanitizeReservationDepositPayments(payments, liveCartItems);
    if (staleReservationDeposits.length > 0) {
      setPayments((currentPayments) => currentPayments.filter(
        (payment) => !staleReservationDeposits.includes(payment)
      ));
      setFieldErrors((prev) => ({ ...prev, payment: 'O sinal da reserva não é mais válido.' }));
      toast.error('O sinal desta reserva foi estornado ou retido. Ele foi removido — refaça o pagamento.');
      return;
    }
    const validTradeIns = keepActiveReservationTradeIns(tradeInItems, liveCartItems);
    if (validTradeIns.length < tradeInItems.length) {
      setTradeInItems(validTradeIns);
      toast.error('A reserva desta troca foi cancelada. A troca foi removida — refaça o pagamento.');
      return;
    }
    const incompleteTradeIn = tradeInItems.find(isReservationTradeInIncomplete);
    if (incompleteTradeIn) {
      setStep(2);
      toast.error(`Complete os dados da troca ${incompleteTradeIn.model} antes de finalizar a venda.`);
      return;
    }
    if (negotiatedSubtotal <= 0) {
      setFieldErrors((prev) => ({ ...prev, pricing: 'Informe um valor negociado maior que zero.' }));
      return;
    }
    if (clientOwedAmount > 0 && clientPaymentMode === 'immediate' && !clientPaymentAccount) {
      toast.error('Selecione a conta/cofre de origem do pagamento ao cliente.');
      return;
    }
    if (hasPaymentPending) {
      setFieldErrors((prev) => ({ ...prev, payment: 'Existe pagamento pendente.' }));
      return;
    }
    if (hasPaymentOverage) {
      setFieldErrors((prev) => ({ ...prev, payment: 'Pagamento excede o total da venda. Ajuste ou remova pagamentos.' }));
      return;
    }

    finishSaleInFlightRef.current = true;
    const saleDate = originalSaleDate ? new Date(originalSaleDate) : new Date();
    const saleId = originalSaleId || pendingSaleIdRef.current || newId('sale');
    pendingSaleIdRef.current = saleId;
    const saleCustomerSnapshot = customers.find((customer) => customer.id === selectedClient) || null;

    const { sale: newSale, saleForDb } = buildSalePayload({
      saleId,
      saleDate,
      selectedClient,
      selectedSeller,
      selectedStore,
      cartItems,
      tradeInItems,
      payments,
      itemWarrantyDays,
      totals: {
        originalSubtotal,
        negotiatedSubtotal,
        tradeInValue,
        discountAmount,
        discountPercent,
        totalToPay,
        clientOwedAmount
      },
      discountType: discountConfig.type,
      commission,
      createTradeInId: () => newId('sti'),
      clientPaymentMode,
      clientPaymentAccount,
      clientPaymentMethod,
      clientPaymentNotes,
      clientPaymentDueDate
    });

    try {
      await run(async () => {
        const createdSale = await addSale(saleForDb);
        pendingSaleIdRef.current = null;
        receiptDelivery.showSale(createdSale, saleCustomerSnapshot);
        setOriginalSaleId(null);
        setOriginalSaleDate(null);
        setStep(3);
        clearPdvDraft(window.localStorage);
        setHasDraftInStorage(false);
        // <main> owns the scroll on every breakpoint (see note above).
        const mainEl = document.querySelector<HTMLElement>('main');
        if (mainEl) mainEl.scrollTop = 0;
        window.scrollTo(0, 0);
        trackUxEvent({
          name: 'pdv_sale_finished',
          screen: 'PDV',
          role: role || undefined,
          metadata: {
            total: newSale.total,
            payments: newSale.paymentMethods.length,
            itemsCount: newSale.items.length,
            tradeInsCount: newSale.tradeIns?.length || 0
          },
          ts: new Date().toISOString()
        });
        if (clientOwedAmount > 0) {
          if (clientPaymentMode === 'immediate') {
            toast.success(`Venda finalizada — R$ ${formatCurrency(clientOwedAmount)} pago ao cliente via ${clientPaymentMethod}.`);
          } else {
            toast.success(`Venda finalizada — R$ ${formatCurrency(clientOwedAmount)} adicionado às dívidas ativas.`);
          }
        } else {
          toast.success('Venda registrada.');
        }
      }, { errorMsg: 'Não foi possível concluir a venda.', setLoading: setIsFinishingSale });
    } finally {
      finishSaleInFlightRef.current = false;
    }
  };

  const resetSaleFlow = () => {
    receiptDelivery.reset();
    setStep(1);
    setSelectedStore('');
    setSelectedSeller('');
    setSelectedClient('');
    setSelectedProduct(null);
    setCartItems([]);
    setDuplicateImeiItems([]);
    setProductConditionFilter(Condition.USED);
    setStoreWarrantyDays(90);
    setItemWarrantyDays({});
    setTradeInItems([]);
    setPayments([]);
    setNegotiatedPrice(0);
    setNegotiatedPriceInput('');
    setDiscountConfig({ type: 'amount', value: 0 });
    setDiscountDraftType('amount');
    setDiscountDraftValue('');
    setCommission(50);
    setIsFinishingSale(false);
    finishSaleInFlightRef.current = false;
    pendingSaleIdRef.current = null;
    setFieldErrors({});
    setBasicPaymentType('Pix');
    setBasicPaymentForm(emptyBasicPaymentForm());
    setCardPaymentForm(emptyCardPaymentForm());
    setDebitCardPaymentForm(emptyDebitCardPaymentForm());
    setDebtPaymentForm(emptyDebtPaymentForm());
    setClientPaymentMode('immediate');
    setClientPaymentAccount(ACCOUNT_BANK);
    setClientPaymentMethod('Pix');
    setClientPaymentNotes('');
    setClientPaymentDueDate('');
    setOriginalSaleId(null);
    setOriginalSaleDate(null);
    draftLoadedRef.current = false;
    pendingDraftRef.current = null;
    draftConsumedRef.current = true;
    setHasDraftInStorage(false);
    clearPdvDraft(window.localStorage);
  };

  if (step === 3 && lastSale) {
    return (
      <SaleSuccessScreen
        sale={lastSale}
        delivery={receiptDelivery}
        businessProfile={businessProfile}
        onNewSale={resetSaleFlow}
      />
    );
  }

  return (
    <div className="pdv-new-page space-y-4 md:space-y-5 lg:space-y-4">
      <PdvStepNav step={step} onGoToStep={goToStep} />

      <PdvNotices
        hasDraftInStorage={hasDraftInStorage}
        onDiscardDraft={handleDiscardDraft}
        originalSaleId={originalSaleId}
        originalSaleDate={originalSaleDate}
      />

      <div className="pdv-new-grid grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] gap-4 md:gap-5 lg:gap-4 items-start">
      <div className="pdv-new-main space-y-3 md:space-y-4 lg:space-y-3">
        {step === 1 && (
          <SaleParticipantsCard
            stores={stores}
            sellers={sellers}
            customers={customers}
            store={{
              value: selectedStore,
              onChange: (value) => {
                setSelectedStore(value);
                setFieldErrors((prev) => ({ ...prev, store: undefined, product: undefined }));
              },
              error: fieldErrors.store
            }}
            seller={{
              value: selectedSeller,
              onChange: (value) => {
                setSelectedSeller(value);
                setFieldErrors((prev) => ({ ...prev, seller: undefined }));
              },
              onAddNew: canAddSeller ? () => openSellerModal() : undefined,
              error: fieldErrors.seller
            }}
            client={{
              value: selectedClient,
              onChange: (value) => {
                setSelectedClient(value);
                setFieldErrors((prev) => ({ ...prev, client: undefined }));
              },
              onAddNew: () => openCustomerModal(),
              error: fieldErrors.client
            }}
            commission={{
              input: commissionInput,
              onChange: setCommission,
              onBlur: () => setCommissionInput((prev) => prev.trim() ? formatDecimalBRL(parseDecimalBRL(prev)) : '0,00')
            }}
          />
        )}

        {step === 2 && (
        <div className="space-y-3 md:space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 md:gap-4">
            <div className="space-y-3 md:space-y-4">
              <ProductCartCard
                picker={{
                  conditionFilter: productConditionFilter,
                  onConditionChange: handleProductConditionFilterChange,
                  storeName: selectedStore ? (stores.find((store) => store.id === selectedStore)?.name || 'loja selecionada') : null,
                  availableCount: availableStock.length,
                  filteredCount: filteredProductStock.length,
                  selectedProductId: selectedProduct?.id || '',
                  onSelectProduct: handleSelectProduct,
                  productOptions,
                  productError: fieldErrors.product,
                  onAddToCart: handleAddSelectedProductToCart
                }}
                cart={{ cartItems, originalSubtotal, onRemoveCartItem: handleRemoveCartItem }}
              />

              <StoreWarrantyCard
                cartItems={cartItems}
                itemWarrantyDays={itemWarrantyDays}
                onWarrantyChange={(stockItemId, days) => setItemWarrantyDays((prev) => ({ ...prev, [stockItemId]: days }))}
                reducedMotion={Boolean(reducedMotion)}
              />
            </div>

            <TradeInCard
              items={tradeInItems}
              totalValue={tradeInValue}
              onAdd={() => openTradeInForm()}
              onEdit={(item) => openTradeInForm(tradeInFormPrefill(item))}
              onPriceChange={(tradeInId, price) => setTradeInItems((prev) => prev.map((item) => (
                item.id === tradeInId ? { ...item, purchasePrice: price } : item
              )))}
              onRemove={(tradeInId) => setTradeInItems((prev) => prev.filter((item) => item.id !== tradeInId))}
            />
          </div>
        </div>
        )}

        {step === 3 && (
          <CompletionChecklist
            hasSeller={Boolean(selectedSeller)}
            hasStore={Boolean(selectedStore)}
            hasClient={Boolean(selectedClient)}
            cartCount={cartItems.length}
            isPaymentBalanced={isPaymentBalanced}
          />
        )}

        <StepActionsBar
          step={step}
          cartCount={cartItems.length}
          amount={step === 3 ? remaining : totalToPay}
          isAmountAlert={step === 3 && (hasPaymentPending || hasPaymentOverage)}
          onBack={handleBackStep}
          onNext={() => goToStep((step + 1) as 2 | 3)}
        />
      </div>

      <div className="pdv-summary-card ios-card p-4 md:p-5 lg:p-4 flex flex-col lg:sticky lg:self-start lg:top-[calc(52px+env(safe-area-inset-top,0px)+1rem)] xl:top-4 lg:max-h-[calc(100dvh-52px-env(safe-area-inset-top,0px)-2rem)] xl:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
        <h3 className="text-ios-title-2 font-bold app-text-primary mb-4 md:mb-5 lg:mb-4">Resumo</h3>

        <div className="pdv-summary-lines space-y-2.5 md:space-y-3 flex-1">

          <SummaryTotals
            originalSubtotal={originalSubtotal}
            negotiatedSubtotal={negotiatedSubtotal}
            discountAmount={discountAmount}
            discountPercentSuffix={discountPercentSuffix}
            tradeInCount={tradeInItems.length}
            tradeInValue={tradeInValue}
            totalToPay={totalToPay}
          />
          {step === 3 && (
            <>
              {payments.length > 0 && (
                <PaidTotals
                  totalPaidNet={totalPaidNet}
                  cardSurchargeTotal={cardSurchargeTotal}
                  totalPaidByCustomer={totalPaidByCustomer + tradeInValue}
                />
              )}

              {clientOwedAmount > 0 ? (
                <ClientRefundPanel
                  amount={clientOwedAmount}
                  form={{
                    mode: clientPaymentMode,
                    account: clientPaymentAccount,
                    method: clientPaymentMethod,
                    notes: clientPaymentNotes,
                    dueDate: clientPaymentDueDate
                  }}
                  handlers={{
                    onModeChange: setClientPaymentMode,
                    onAccountChange: setClientPaymentAccount,
                    onMethodChange: setClientPaymentMethod,
                    onNotesChange: setClientPaymentNotes,
                    onDueDateChange: setClientPaymentDueDate
                  }}
                />
              ) : (
                <PaymentMethodsSection
                  payments={payments}
                  hasPaymentPending={hasPaymentPending}
                  reducedMotion={Boolean(reducedMotion)}
                  onSelectType={handleSelectPaymentType}
                  onRemovePayment={removePayment}
                  tradeInValue={tradeInValue}
                  tradeInCount={tradeInItems.length}
                  paymentError={fieldErrors.payment}
                />
              )}
            </>
          )}
          {/* Negociação depois das formas de pagamento: pagar é o que o passo pede primeiro; ajustar preço é a exceção. */}
          {step === 3 && cartItems.length > 0 && (
            <NegotiationPanel
              cartItems={cartItems}
              negotiatedPriceInput={negotiatedPriceInput}
              onNegotiatedPriceChange={handleNegotiatedPriceChange}
              onNegotiatedPriceBlur={handleNegotiatedPriceBlur}
              originalSubtotal={originalSubtotal}
              negotiatedSubtotal={negotiatedSubtotal}
              hasNegotiatedPriceChange={hasNegotiatedPriceChange}
              discountAmount={discountAmount}
              discountPercentSuffix={discountPercentSuffix}
              onOpenDiscount={handleOpenDiscountModal}
              pricingError={fieldErrors.pricing}
            />
          )}
        </div>

        {step === 3 && (
          <FinishSalePanel
            remaining={remaining}
            hasPaymentPending={hasPaymentPending}
            hasPaymentOverage={hasPaymentOverage}
            canFinish={canFinish}
            isFinishingSale={isFinishingSale}
            finishLabel={getFinishButtonLabel({
              isFinishingSale,
              selectedSeller,
              selectedStore,
              selectedClient,
              cartCount: cartItems.length,
              clientOwedAmount,
              clientPaymentMode,
              clientPaymentAccount,
              hasPaymentPending,
              hasPaymentOverage
            })}
            onSaveDraft={handleSaveDraft}
            onDiscardDraft={handleDiscardDraft}
            onFinish={handleFinishSale}
          />
        )}
      </div>

      
      <AddCustomerModal 
        open={isCustomerModalOpen} 
        onClose={() => closeCustomerModal()}
        onCustomerAdded={(id) => setSelectedClient(id)}
      />
      
      <AddSellerModal
        open={isSellerModalOpen}
        onClose={() => closeSellerModal()}
        onSellerAdded={(id) => setSelectedSeller(id)}
      />

      <StockFormModal
        open={isTradeInModalOpen}
        prefill={tradeInPrefill}
        draftContext="pdv-tradein"
        onClose={() => closeTradeInModal()}
        defaultStatus={StockStatus.PREPARATION}
        onSave={(item) => {
          const tradeInImei = String(item.imei ?? '').trim();
          if (!tradeInImei) {
            toast.error('Informe o IMEI/Serial do aparelho recebido em troca.', {
              durationMs: 8000,
              action: {
                label: 'Continuar sem IMEI/Serial',
                onClick: () => addTradeInItem(item),
              },
            });
            return false;
          }
          if (cartItems.some((cartItem) => String(cartItem.imei ?? '').trim() === tradeInImei)) {
            toast.error('IMEI/Serial da troca já está no carrinho desta venda.');
            return false;
          }
          if (tradeInItems.some((existing) => String(existing.imei ?? '').trim() === tradeInImei && existing.id !== item.id)) {
            toast.error('IMEI/Serial já adicionado como trade-in nesta venda.');
            return false;
          }
          return addTradeInItem(item);
        }}
      />

      <DuplicateImeiModal
        items={duplicateImeiItems}
        stores={stores}
        onClose={() => setDuplicateImeiItems([])}
        onDelete={handleDeleteDuplicateItem}
        onKeep={(stockItemId) => setDuplicateImeiItems((prev) => prev.filter((duplicate) => duplicate.id !== stockItemId))}
      />

      <DiscountModal
        open={isDiscountModalOpen}
        onClose={closeDiscountModal}
        onApply={handleApplyDiscount}
        draftType={discountDraftType}
        onDraftTypeChange={setDiscountDraftType}
        draftValue={discountDraftValue}
        onDraftValueChange={setDiscountDraftValue}
        negotiatedSubtotal={negotiatedSubtotal}
      />

      <BasicPaymentModal
        open={isBasicPaymentModalOpen}
        onClose={closeBasicPaymentModal}
        type={basicPaymentType}
        form={basicPaymentForm}
        setForm={setBasicPaymentForm}
        onConfirm={handleConfirmBasicPayment}
      />

      <CardPaymentModal
        open={isCardPaymentModalOpen}
        onClose={closeCardPaymentModal}
        form={cardPaymentForm}
        setForm={setCardPaymentForm}
        cardFeeSettings={cardFeeSettings}
        onConfirm={handleConfirmCardPayment}
      />

      <DebitCardPaymentModal
        open={isDebitCardPaymentModalOpen}
        onClose={closeDebitCardPaymentModal}
        form={debitCardPaymentForm}
        setForm={setDebitCardPaymentForm}
        debitRate={cardFeeSettings.debitRate}
        onConfirm={handleConfirmDebitCardPayment}
      />

      <DebtPaymentModal
        open={isDebtPaymentModalOpen}
        onClose={closeDebtPaymentModal}
        form={debtPaymentForm}
        setForm={setDebtPaymentForm}
        remaining={remaining}
        onConfirm={handleConfirmDebtPayment}
      />
    </div>
    </div>
  );
};

export default PDV;
