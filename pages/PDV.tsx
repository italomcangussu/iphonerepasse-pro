import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDisclosure } from '../hooks/useDisclosure';
import { AnimatePresence, LayoutGroup, m, useReducedMotion } from 'framer-motion';
import { useData } from '../services/dataContext';
import { StockStatus, StockItem, PaymentMethod, Condition, FinancialAccount } from '../types';
import { User, Smartphone, Check, AlertCircle, ShieldCheck, Trash2, Battery, CreditCard, UserPlus } from 'lucide-react';
import { Combobox } from '../components/ui/Combobox';
import { AddCustomerModal } from '../components/AddCustomerModal';
import { AddSellerModal } from '../components/AddSellerModal';
import { StockFormModal } from '../components/StockFormModal';
import { useToast } from '../components/ui/ToastProvider';
import { useAsyncHandler } from '../hooks/useAsyncHandler';
import { iosSnappySpring, iosSpring } from '../components/motion/transitions';
import { newId } from '../utils/id';
import { useAuth } from '../contexts/AuthContext';
import { usePermissions } from '../contexts/PermissionsContext';
import { trackUxEvent } from '../services/telemetry';
import { Link } from 'react-router-dom';
import { calculateCardCharge, getCardRate } from '../utils/cardFees';
import { ACCOUNT_BANK } from '../utils/financialAccounts';
import { ObservationsList } from '../components/ObservationsList';
import { roundCurrency, type DiscountInputType } from '../utils/pdvPricing';
import { filterProductSearchOptions } from '../utils/productSearch';
import { supportsDeviceRam } from '../components/stock-form/stockDeviceOptions';
import { formatDateTimeBRL, formatDecimalBRL, getCpfOrCnpjLabel, maskDecimalInput, parseDecimalBRL } from '../utils/inputMasks';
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
import { ClientRefundPanel } from './pdv/summary/ClientRefundPanel';
import { NegotiationPanel } from './pdv/summary/NegotiationPanel';
import { PaymentMethodsSection } from './pdv/summary/PaymentMethodsSection';
import { getFinishButtonLabel } from './pdv/summary/finishButtonLabel';
import { isPdvClientRefundMethod, type ClientPaymentMode } from './pdv/summary/clientRefund';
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

// Same thresholds as Inventory's battery badge (>89 green, >79 amber, else red).
const getBatteryTextClass = (batteryHealth: number): string => {
  if (batteryHealth > 89) return 'text-green-600 dark:text-green-400';
  if (batteryHealth > 79) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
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

  useEffect(() => {
    const draft = pendingDraftRef.current;
    if (!draft || draftConsumedRef.current) return;

    const userEditedBeforeDraftRestore =
      step !== 1 ||
      !!selectedStore ||
      !!selectedSeller ||
      !!selectedClient ||
      !!selectedProduct ||
      cartItems.length > 0 ||
      payments.length > 0 ||
      tradeInItems.length > 0 ||
      negotiatedPriceInput !== '';

    if (userEditedBeforeDraftRestore) {
      draftConsumedRef.current = true;
      pendingDraftRef.current = null;
      return;
    }

    const draftCartIds = Array.isArray(draft.cartItemIds)
      ? draft.cartItemIds
      : draft.selectedProductId
        ? [draft.selectedProductId]
        : [];
    const productsFromDraft = draftCartIds
      .map((id) => stock.find((item) => item.id === id) || null)
      .filter((item): item is StockItem => !!item);

    if (draftCartIds.length > 0 && stock.length === 0) {
      return;
    }

    draftConsumedRef.current = true;
    pendingDraftRef.current = null;

    try {
      if (draft.selectedStore) setSelectedStore(draft.selectedStore);
      if (draft.selectedSeller) setSelectedSeller(draft.selectedSeller);
      if (draft.selectedClient) setSelectedClient(draft.selectedClient);
      if (draft.productConditionFilter === Condition.NEW || draft.productConditionFilter === Condition.USED) {
        setProductConditionFilter(draft.productConditionFilter);
      }
      if (draft.storeWarrantyDays === 90 || draft.storeWarrantyDays === 180 || draft.storeWarrantyDays === 365) {
        setStoreWarrantyDays(draft.storeWarrantyDays);
      }
      if (draft.itemWarrantyDays && typeof draft.itemWarrantyDays === 'object') {
        setItemWarrantyDays(draft.itemWarrantyDays);
      }
      if (Array.isArray(draft.payments)) {
        // O sinal salvo no rascunho pode ter sido estornado/retido depois que a
        // reserva foi liberada — nesse caso ele não pode voltar para a venda.
        const { payments: validPayments, removed } = sanitizeReservationDepositPayments(
          draft.payments,
          productsFromDraft
        );
        setPayments(validPayments);
        if (removed.length > 0) {
          toast.error('O sinal da reserva não é mais válido (reserva cancelada) e foi removido do rascunho.');
        }
      }
      if (typeof draft.commission === 'number') setCommission(draft.commission);
      if (draftCartIds.length > 0) {
        if (productsFromDraft[0] && (productsFromDraft[0].condition === Condition.NEW || productsFromDraft[0].condition === Condition.USED)) {
          setProductConditionFilter(productsFromDraft[0].condition);
        }
        setCartItems(productsFromDraft);
        if (draft.originalSaleId) setOriginalSaleId(draft.originalSaleId);
        if (draft.originalSaleDate) setOriginalSaleDate(draft.originalSaleDate);
        if (Array.isArray(draft.draftTradeIns)) {
          const validTradeIns = keepActiveReservationTradeIns(draft.draftTradeIns, productsFromDraft);
          setTradeInItems(validTradeIns);
          if (validTradeIns.length < draft.draftTradeIns.length) {
            toast.error('A troca da reserva não é mais válida (reserva cancelada) e foi removida do rascunho.');
          }
        }
        if (draft.clientPaymentMode) setClientPaymentMode(draft.clientPaymentMode);
        if (draft.clientPaymentAccount) setClientPaymentAccount(draft.clientPaymentAccount);
        if (draft.clientPaymentMethod) {
          setClientPaymentMethod(isPdvClientRefundMethod(draft.clientPaymentMethod) ? draft.clientPaymentMethod : 'Pix');
        }
        if (draft.clientPaymentNotes) setClientPaymentNotes(draft.clientPaymentNotes);
        if (draft.clientPaymentDueDate) setClientPaymentDueDate(draft.clientPaymentDueDate);
        
        // Aceita o formato antigo ("3000.00") e o atual ("3000,00").
        const draftNegotiatedPrice = parseDecimalBRL(draft.negotiatedPriceInput);
        const hasValidDraftNegotiatedPrice =
          !!draft.negotiatedPriceInput && Number.isFinite(draftNegotiatedPrice) && draftNegotiatedPrice > 0;
        // Sem valor negociado válido no draft, deixa o efeito do carrinho
        // preencher com o preço de tabela — o campo nunca abre vazio/zerado.
        // O valor negociado só vale para o mesmo carrinho: se algum aparelho do
        // rascunho saiu do estoque, o efeito do carrinho recalcula pela tabela.
        const isDraftCartComplete = productsFromDraft.length === draftCartIds.length;
        draftLoadedRef.current = hasValidDraftNegotiatedPrice && isDraftCartComplete;
        if (draft.discountConfig) setDiscountConfig(draft.discountConfig);
        if (draftLoadedRef.current) {
          setNegotiatedPriceInput(toCurrencyInput(draftNegotiatedPrice));
          setNegotiatedPrice(draftNegotiatedPrice);
        }
      }
    } catch {
      // Ignore malformed draft payload.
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
  const productOptions = useMemo(() => {
    const cartIds = new Set(cartItems.map((item) => item.id));
    return filteredProductStock.filter((item) => !cartIds.has(item.id)).map((item) => ({
      id: item.id,
      label: `${item.model}${supportsDeviceRam(item.type) && item.ram ? ` ${item.ram} RAM` : ''}${item.capacity ? ` ${item.capacity}` : ''}`,
      // Plain-text search source (filterProductSearchOptions matches on it).
      subLabel: `IMEI/Serial: ${item.imei || '-'} • ${item.color || 'Sem cor'} • R$ ${item.sellPrice.toLocaleString('pt-BR')} • ${item.condition}`,
      description: (
        <span className="block space-y-0.5">
          <span className="flex items-center gap-1.5 min-w-0">
            {item.condition === Condition.USED && item.batteryHealth != null && (
              <span className={`inline-flex items-center gap-0.5 font-semibold shrink-0 ${getBatteryTextClass(item.batteryHealth)}`}>
                <Battery size={12} aria-hidden="true" />
                {item.batteryHealth}%
              </span>
            )}
            <span className="truncate">
              {item.color || 'Sem cor'}
              {item.hasBox ? ' · Com caixa' : ''}
            </span>
          </span>
          <span className="block truncate tabular-nums">
            IMEI/Serial: {item.imei || '—'}
          </span>
          <ObservationsList raw={item.observations} label={null} inline className="mt-0.5" />
        </span>
      ),
      trailing: (
        <span className="text-sm font-semibold tabular-nums">
          R$ {item.sellPrice.toLocaleString('pt-BR')}
        </span>
      )
    }));
  }, [cartItems, filteredProductStock]);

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
      <div className="pdv-step-card ios-card p-2 md:p-4">
        <LayoutGroup id="pdv-step-nav">
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 1 as const, title: 'Cliente' },
              { id: 2 as const, title: 'Produtos' },
              { id: 3 as const, title: 'Pagamento' }
            ].map((item) => {
              const isCurrent = step === item.id;
              const isCompleted = step > item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => goToStep(item.id)}
                  className={`relative flex min-h-[44px] md:min-h-[2.875rem] items-center justify-center px-2 py-2 rounded-ios-lg text-center text-ios-caption md:text-sm font-semibold border transition-colors overflow-hidden ${
                    isCurrent
                      ? 'text-white border-brand-500'
                      : isCompleted
                        ? 'bg-green-50 dark:bg-green-900/15 text-green-700 dark:text-green-300 border-green-200 dark:border-green-900/40'
                        : 'bg-(--ds-color-surface) app-text-secondary app-border'
                  }`}
                >
                  {isCurrent && (
                    <m.span
                      layoutId="pdv-active-step-pill"
                      aria-hidden="true"
                      className="absolute inset-0 bg-brand-500 shadow-ios26-md"
                      transition={iosSnappySpring}
                    />
                  )}
                  <span className="relative z-10">{item.id}. {item.title}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      {hasDraftInStorage && (
        <div className="rounded-ios-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-900/20 px-4 py-3 flex items-center justify-between gap-3 text-sm shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-amber-600 dark:text-amber-400 text-lg flex-shrink-0">📝</span>
            <div className="min-w-0">
              <p className="font-semibold text-amber-900 dark:text-amber-200">Rascunho de venda ativo</p>
              <p className="text-amber-700 dark:text-amber-400 text-xs mt-0.5 truncate">
                Há um rascunho em andamento carregado neste PDV.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDiscardDraft}
            className="ios-button-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 flex-shrink-0 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 font-medium"
          >
            <Trash2 size={14} />
            Descartar rascunho
          </button>
        </div>
      )}

      {originalSaleId && (
        <div className="rounded-ios-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 flex items-center gap-3 text-sm">
          <span className="text-amber-600 dark:text-amber-400 text-lg">✏️</span>
          <div>
            <p className="font-semibold text-amber-700 dark:text-amber-300">Modo Edição</p>
            <p className="text-amber-600 dark:text-amber-400 text-xs mt-0.5">
              Você está editando uma venda existente. A venda original já foi estornada.
              {originalSaleDate && ` Data original: ${formatDateTimeBRL(originalSaleDate)}.`}
              {' '}Finalize para salvar as alterações.
            </p>
          </div>
        </div>
      )}

      <div className="pdv-new-grid grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,1fr)] gap-4 md:gap-5 lg:gap-4 items-start">
      <div className="pdv-new-main space-y-3 md:space-y-4 lg:space-y-3">
        {step === 1 && (
        <div className="ios-card p-4 md:p-5 lg:p-4">
          <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary mb-3 lg:mb-2 flex items-center gap-2">
            <User size={20} className="text-brand-500" />
            Loja, Vendedor e Cliente
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <Combobox
                label="Loja"
                placeholder="Selecionar Loja..."
                value={selectedStore}
                onChange={(value) => {
                  setSelectedStore(value);
                  setFieldErrors((prev) => ({ ...prev, store: undefined, product: undefined }));
                }}
                options={stores.map((store) => ({
                  id: store.id,
                  label: store.name,
                  subLabel: store.city
                }))}
                errorMessage={fieldErrors.store}
              />
            </div>
            <div>
              <Combobox
                label="Vendedor"
                placeholder="Buscar Vendedor..."
                value={selectedSeller}
                onChange={(value) => {
                  setSelectedSeller(value);
                  setFieldErrors((prev) => ({ ...prev, seller: undefined }));
                }}
                options={sellers.map(s => ({ id: s.id, label: s.name }))}
                onAddNew={canAddSeller ? () => openSellerModal() : undefined}
                addNewLabel="Novo Vendedor"
                errorMessage={fieldErrors.seller}
              />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-start">
              <div className="min-w-0">
                <Combobox
                  label="Cliente"
                  placeholder="Buscar Cliente..."
                  value={selectedClient}
                  onChange={(value) => {
                    setSelectedClient(value);
                    setFieldErrors((prev) => ({ ...prev, client: undefined }));
                  }}
                  options={customers.map(c => ({ 
                    id: c.id, 
                    label: c.name, 
                    subLabel: c.cpf ? `${getCpfOrCnpjLabel(c.cpf)}: ${c.cpf}` : undefined
                  }))}
                  onAddNew={() => openCustomerModal()}
                  addNewLabel="Novo Cliente"
                  errorMessage={fieldErrors.client}
                />
              </div>
              <button
                type="button"
                className="ios-button-secondary mt-6 flex h-11 w-11 shrink-0 items-center justify-center p-0"
                onClick={() => openCustomerModal()}
                title="Cadastrar Cliente"
                aria-label="Cadastrar Cliente"
              >
                <UserPlus size={20} />
              </button>
            </div>
          </div>
          
          {selectedSeller && (
            <div className="mt-3 p-3 app-surface-soft rounded-ios-lg">
              <label className="ios-label">Comissão do Vendedor</label>
              <div className="flex items-center gap-3">
                <span className="text-ios-subhead">R$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  className="ios-input w-32 tabular-nums"
                  onFocus={(e) => e.target.select()}
                  value={commissionInput}
                  placeholder="0,00"
                  onChange={(e) => setCommission(e.target.value)}
                  onBlur={() => setCommissionInput((prev) => prev.trim() ? formatDecimalBRL(parseDecimalBRL(prev)) : '0,00')}
                />
              </div>
            </div>
          )}
        </div>
        )}

        {step === 2 && (
        <div className="space-y-3 md:space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 md:gap-4">
            <div className="space-y-3 md:space-y-4">
              <div className="ios-card p-4 md:p-5 lg:p-4">
                <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary mb-3 lg:mb-2 flex items-center gap-2">
                  <Smartphone size={20} className="text-brand-500" />
                  Produto
                </h3>

                <div className="mb-3">
                  <label className="ios-label">Condição</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[Condition.NEW, Condition.USED].map((condition) => {
                      const isSelected = productConditionFilter === condition;
                      return (
                        <button
                          key={condition}
                          type="button"
                          onClick={() => handleProductConditionFilterChange(condition)}
                          className={`ios-button-secondary text-sm ${
                            isSelected
                              ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-900/20 dark:text-brand-300'
                              : ''
                          }`}
                          aria-pressed={isSelected}
                        >
                          {condition}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  {selectedStore && (
                    <p className="text-xs app-text-muted">
                      Mostrando aparelhos {productConditionFilter.toLowerCase()}s disponíveis de {stores.find((store) => store.id === selectedStore)?.name || 'loja selecionada'}.
                    </p>
                  )}
                  <div className="space-y-2">
                    <Combobox
                      label="Produto"
                      placeholder="Buscar Produto..."
                      searchPlaceholder="Ex.: 13 256 azul, ou o IMEI/Serial"
                      value={selectedProduct?.id || ''}
                      onChange={handleSelectProduct}
                      options={productOptions}
                      filterOptions={filterProductSearchOptions}
                      minSearchChars={2}
                      minSearchMessage="Digite ao menos 2 caracteres."
                      errorMessage={fieldErrors.product}
                      className="min-w-0"
                    />
                    <button
                      type="button"
                      onClick={handleAddSelectedProductToCart}
                      disabled={!selectedProduct}
                      className="ios-button-primary w-full disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Adicionar ao carrinho
                    </button>
                  </div>
                  {!selectedStore && (
                    <div className="text-center py-5 space-y-2">
                      <p className="text-ios-body app-text-muted">Selecione uma loja na etapa 1 para carregar os aparelhos.</p>
                    </div>
                  )}
                  {selectedStore && availableStock.length === 0 && (
                    <div className="text-center py-5 space-y-2">
                      <p className="text-ios-body app-text-muted">Sem estoque disponível nesta loja.</p>
                      <Link to="/inventory" className="ios-button-tinted inline-flex">
                        Ir para Estoque
                      </Link>
                    </div>
                  )}
                  {selectedStore && availableStock.length > 0 && filteredProductStock.length === 0 && (
                    <div className="text-center py-5 space-y-2">
                      <p className="text-ios-body app-text-muted">Sem aparelhos {productConditionFilter.toLowerCase()}s disponíveis nesta loja.</p>
                    </div>
                  )}
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="ios-section-header px-0">Carrinho ({cartItems.length})</p>
                      <span className="text-xs app-text-muted">Subtotal R$ {formatCurrency(originalSubtotal)}</span>
                    </div>
                    {cartItems.length === 0 ? (
                      <p className="text-sm app-text-muted">Nenhum aparelho no carrinho.</p>
                    ) : (
                      <div className="space-y-2">
                        {cartItems.map((item, index) => (
                          <div key={item.id} className="ios-card p-3 border-2 border-brand-500 bg-brand-50 dark:bg-brand-900/20">
                            <div className="flex justify-between items-start gap-3">
                              <div className="min-w-0">
                                <p className="font-bold app-text-primary text-base">{index + 1}. {item.model}</p>
                                <p className="text-sm app-text-muted">{[supportsDeviceRam(item.type) && item.ram ? `${item.ram} RAM` : null, item.capacity || 'Sem capacidade', item.color || 'Sem cor'].filter(Boolean).join(' • ')}</p>
                                <p className="text-xs app-text-muted mt-1">IMEI/Serial: {item.imei || '-'} • {item.condition}</p>
                                <p className="text-xs app-text-muted mt-1">R$ {formatCurrency(item.sellPrice)}</p>
                                <ObservationsList raw={item.observations} className="mt-1" />
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveCartItem(item.id)}
                                className="w-11 h-11 hit-target-44 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors"
                                aria-label={`Remover ${item.model} do carrinho`}
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {cartItems.some((item) => item.condition === Condition.USED) && (
                  <m.div
                    key="pdv-store-warranty"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
                    transition={iosSpring}
                    className="ios-card p-4 md:p-5 lg:p-4 border-green-200 dark:border-green-900/40 bg-green-50/70 dark:bg-green-900/10"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary flex items-center gap-2">
                          <ShieldCheck size={20} className="text-green-600" />
                          Garantia
                        </h3>
                        <p className="text-sm app-text-secondary mt-1">
                          Defina a garantia de loja para cada aparelho seminovo.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 space-y-3">
                      {cartItems
                        .filter((item) => item.condition === Condition.USED)
                        .map((item) => (
                          <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-ios-lg bg-white/70 dark:bg-surface-dark-100/70 border border-green-200/70 dark:border-green-900/40 px-3 py-3">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold app-text-primary truncate">
                                {item.model}
                                {item.capacity ? ` ${item.capacity}` : ''}
                              </p>
                              <p className="text-xs app-text-muted break-all">IMEI/Serial: {item.imei || '-'}</p>
                            </div>
                            <select
                              className="ios-input w-full sm:w-36 shrink-0"
                              value={itemWarrantyDays[item.id] || 90}
                              onChange={(event) => {
                                const value = Number(event.target.value) as StoreWarrantyDays;
                                setItemWarrantyDays((prev) => ({ ...prev, [item.id]: value }));
                              }}
                            >
                              <option value={90}>90 dias</option>
                              <option value={180}>180 dias</option>
                              <option value={365}>1 ano</option>
                            </select>
                          </div>
                        ))}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>

            <div className="ios-card p-4 md:p-5 lg:p-4">
              <div className="flex justify-between items-center mb-3 lg:mb-2">
                <h3 className="text-ios-headline md:text-ios-title-3 font-bold app-text-primary">Troca (Trade-In)</h3>
                <button
                  type="button"
                  onClick={() => openTradeInForm()}
                  className="-mr-2 inline-flex min-h-[44px] items-center rounded-ios px-2 text-brand-500 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-brand-900/20 text-ios-subhead font-medium transition-colors"
                >
                  + Adicionar
                </button>
              </div>
              {tradeInItems.length > 0 ? (
                <div className="space-y-2">
                  {tradeInItems.map((tradeInItem, index) => (
                    <div key={`${tradeInItem.id}-${index}`} className="ios-card p-3 border-2 border-accent-500 bg-accent-50 dark:bg-accent-900/20">
                      <div className="flex justify-between items-start">
                        <div className="min-w-0 flex-1">
                          <p className="font-bold app-text-primary text-base">{tradeInItem.model}</p>
                          <p className="text-sm app-text-muted">
                            {[tradeInItem.capacity, tradeInItem.color || 'N/A'].filter(Boolean).join(' · ')} · IMEI/Serial {tradeInItem.imei || '-'}
                          </p>
                          <div className="flex items-center gap-4 mt-2">
                            {tradeInItem.reservationTradeIn && (
                              <span className="text-ios-caption font-semibold text-accent-700 dark:text-accent-300">Da reserva</span>
                            )}
                            {tradeInItem.condition === Condition.USED && tradeInItem.batteryHealth && (
                              <span className="flex items-center gap-1 text-ios-caption font-semibold" style={{ color: tradeInItem.batteryHealth > 89 ? '#34C759' : tradeInItem.batteryHealth > 79 ? '#FF9500' : '#FF3B30' }}>
                                <Battery size={14} />
                                {tradeInItem.batteryHealth}%
                              </span>
                            )}
                            <span className="text-ios-caption app-text-muted">{tradeInItem.condition}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 ml-3 shrink-0">
                          <label className="flex flex-col items-end text-base font-bold text-accent-600 dark:text-accent-400">
                            <span className="text-ios-caption uppercase tracking-wide app-text-muted font-medium">R$ {formatCurrency(tradeInItem.purchasePrice || 0)}</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Valor recebido da troca ${tradeInItem.model}`}
                              value={tradeInItem.purchasePrice ? String(tradeInItem.purchasePrice).replace('.', ',') : ''}
                              placeholder="0,00"
                              onChange={(event) => {
                                const masked = maskDecimalInput(event.target.value, { maxDecimals: 2 });
                                const next = parseDecimalBRL(masked);
                                setTradeInItems((prev) => prev.map((item) =>
                                  item.id === tradeInItem.id
                                    ? { ...item, purchasePrice: Number.isFinite(next) ? roundCurrency(Math.max(0, next)) : 0 }
                                    : item
                                ));
                              }}
                              className="w-24 min-h-[44px] text-right text-base bg-transparent border-b border-accent-300 dark:border-accent-700 focus:outline-none focus:border-accent-500 tabular-nums"
                            />
                          </label>
                          <button
                            onClick={() => setTradeInItems((prev) => prev.filter((item) => item.id !== tradeInItem.id))}
                            className="w-11 h-11 hit-target-44 flex items-center justify-center text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors"
                            aria-label={`Remover troca ${tradeInItem.model}`}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      {tradeInItem.reservationTradeIn && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm app-text-secondary">
                            {isReservationTradeInIncomplete(tradeInItem)
                              ? 'Falta informar IMEI/Serial, condição e bateria.'
                              : 'Dados conferidos.'}
                          </p>
                          <button
                            type="button"
                            className="ios-button-secondary inline-flex min-h-[44px] items-center px-3 text-sm"
                            onClick={() => openTradeInForm(tradeInFormPrefill(tradeInItem))}
                          >
                            {tradeInItem.reservationTradeIn.pending ? 'Completar dados' : 'Editar dados'}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="pt-1 text-sm app-text-secondary flex justify-between">
                    <span>Subtotal das entradas</span>
                    <span className="font-semibold">R$ {tradeInValue.toLocaleString('pt-BR')}</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm app-text-muted">
                  Nenhum aparelho de troca adicionado.
                </p>
              )}
            </div>
          </div>
        </div>
        )}

        {step === 3 && (
          <div className="space-y-3 md:space-y-4">
            <section className="ios-card p-3" aria-labelledby="pdv-checklist-title">
              <h3 id="pdv-checklist-title" className="sr-only">Checklist de Conclusão</h3>
              <ul className="flex flex-wrap gap-2">
                {[
                  { label: 'Vendedor', done: Boolean(selectedSeller) },
                  { label: 'Loja', done: Boolean(selectedStore) },
                  { label: 'Cliente', done: Boolean(selectedClient) },
                  { label: `${cartItems.length} aparelho${cartItems.length !== 1 ? 's' : ''}`, done: cartItems.length > 0 },
                  { label: 'Pagamento', done: isPaymentBalanced },
                ].map((item) => (
                  <li
                    key={item.label}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      item.done
                        ? 'bg-green-50 text-green-700 dark:bg-green-900/25 dark:text-green-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-900/25 dark:text-red-300'
                    }`}
                  >
                    {item.done ? <Check size={14} aria-hidden="true" /> : <AlertCircle size={14} aria-hidden="true" />}
                    <span className="sr-only">{item.done ? 'OK:' : 'Pendente:'}</span>
                    {item.label}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {/* No celular a barra fica presa acima da tab bar: avançar na zona do polegar. */}
        <div
          data-testid="pdv-step-actions"
          className="flex items-center justify-between gap-3 max-lg:sticky max-lg:z-20 max-lg:bottom-[calc(50px+env(safe-area-inset-bottom,0px)+0.5rem)] md:max-lg:bottom-3 max-lg:rounded-ios-lg max-lg:p-2 pdv-step-actions"
        >
          <button
            type="button"
            onClick={handleBackStep}
            aria-label="Voltar etapa"
            className="ios-button-secondary shrink-0 whitespace-nowrap max-lg:px-3"
            disabled={step === 1}
          >
            <span className="lg:hidden">Voltar</span>
            <span className="max-lg:hidden">Voltar etapa</span>
          </button>
          <div className="lg:hidden min-w-0 flex-1 text-center leading-tight">
            <span className="block text-ios-caption app-text-muted">{step === 3 ? 'Restante' : 'Total'}</span>
            <span className={`block truncate text-ios-subhead font-bold tabular-nums ${step === 3 && (hasPaymentPending || hasPaymentOverage) ? 'text-ios-red' : 'app-text-primary'}`}>
              R$ {formatCurrency(step === 3 ? remaining : totalToPay)}
            </span>
          </div>
          {step < 3 && (
            <button
              type="button"
              onClick={() => goToStep((step + 1) as 2 | 3)}
              aria-label={step === 2 ? `Avançar para pagamento${cartItems.length > 0 ? ` (${cartItems.length})` : ''}` : 'Continuar'}
              className="ios-button-primary shrink-0 whitespace-nowrap max-lg:px-4"
            >
              {step === 2 ? (
                <>
                  <span className="lg:hidden">Pagamento</span>
                  <span className="max-lg:hidden">Avançar para pagamento</span>
                  {cartItems.length > 0 && <span className="tabular-nums">({cartItems.length})</span>}
                </>
              ) : 'Continuar'}
            </button>
          )}
        </div>
      </div>

      <div className="pdv-summary-card ios-card p-4 md:p-5 lg:p-4 flex flex-col lg:sticky lg:self-start lg:top-[calc(52px+env(safe-area-inset-top,0px)+1rem)] xl:top-4 lg:max-h-[calc(100dvh-52px-env(safe-area-inset-top,0px)-2rem)] xl:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
        <h3 className="text-ios-title-2 font-bold app-text-primary mb-4 md:mb-5 lg:mb-4">Resumo</h3>

        <div className="pdv-summary-lines space-y-2.5 md:space-y-3 flex-1">

          <div className="flex justify-between app-text-muted">
            <span className="text-ios-subhead">Preço de tabela</span>
            <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(originalSubtotal)}</span>
          </div>
          <div className="flex justify-between app-text-muted">
            <span className="text-ios-subhead">Subtotal negociado</span>
            <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(negotiatedSubtotal)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="flex justify-between text-red-600">
              <span className="text-ios-subhead">
                Desconto
                {discountPercentSuffix}
              </span>
              <span className="text-ios-subhead font-medium">- R$ {formatCurrency(discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between app-text-muted">
            <span className="text-ios-subhead">Subtotal após desconto</span>
            <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(negotiatedSubtotal - discountAmount)}</span>
          </div>
          {tradeInItems.length > 0 && (
            <div className="flex justify-between text-green-600">
              <span className="text-ios-subhead">Desconto Troca ({tradeInItems.length})</span>
              <span className="text-ios-subhead font-medium">- R$ {formatCurrency(tradeInValue)}</span>
            </div>
          )}
          <div className="border-t app-border pt-3 flex justify-between items-center">
            <span className="text-ios-title-3 font-bold app-text-primary">Total</span>
            <span className="text-ios-title-2 md:text-ios-large font-bold text-brand-500 tabular-nums">
              R$ {formatCurrency(totalToPay)}
            </span>
          </div>
          {step === 3 && (
            <>
              {/* Antes do primeiro pagamento estas linhas seriam três zeros empurrando as formas de pagamento para baixo. */}
              {payments.length > 0 && (
                <>
                <div className="flex justify-between app-text-muted">
                  <span className="text-ios-subhead">Total líquido recebido</span>
                  <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(totalPaidNet)}</span>
                </div>
                <div className="flex justify-between app-text-muted">
                  <span className="text-ios-subhead">Acréscimo cartão</span>
                  <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(cardSurchargeTotal)}</span>
                </div>
                <div className="flex justify-between app-text-muted">
                  <span className="text-ios-subhead">Total pago pelo cliente</span>
                  <span className="text-ios-subhead font-medium app-text-primary">R$ {formatCurrency(totalPaidByCustomer + tradeInValue)}</span>
                </div>
                </>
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
          <details className="mt-3 rounded-ios-lg border app-border p-3">
            <summary className="flex min-h-6 items-center gap-2 cursor-pointer list-none select-none">
              <CreditCard size={18} className="text-brand-500" />
              <span className="text-sm font-semibold app-text-primary">Cartão com Acréscimo</span>
            </summary>
            <p className="text-sm app-text-secondary mt-3">
              No cartão de crédito e débito, o valor informado no PDV é líquido para a loja. O cliente paga o valor bruto com acréscimo conforme a taxa configurada.
            </p>
          </details>
        )}

        {step === 3 && (
          <div className="mt-3 md:mt-5 lg:mt-4 pt-3 md:pt-4 border-t app-border space-y-2">
            <div className="flex justify-between mb-3">
              <span className="app-text-muted">Restante</span>
              <span className={`font-bold text-ios-title-3 ${hasPaymentPending || hasPaymentOverage ? 'text-ios-red' : 'text-green-600'}`}>
                R$ {formatCurrency(remaining)}
              </span>
            </div>
            {hasPaymentOverage && (
              <p className="text-xs text-red-600">
                Pagamento excedente detectado. Remova ou ajuste uma forma de pagamento.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="w-full ios-button-secondary"
              >
                Salvar rascunho
              </button>

              <button
                type="button"
                onClick={handleDiscardDraft}
                className="w-full ios-button-secondary text-red-600 dark:text-red-400 border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-1.5"
              >
                <Trash2 size={16} />
                Descartar rascunho
              </button>
            </div>

            <button
              type="button"
              onClick={handleFinishSale}
              disabled={isFinishingSale}
              className={`w-full min-h-[50px] text-ios-body font-semibold rounded-ios ${
                canFinish && step === 3 ? 'ios-button-primary' : 'ios-button-secondary opacity-60 cursor-not-allowed'
              }`}
            >
              {getFinishButtonLabel({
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
            </button>
          </div>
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
