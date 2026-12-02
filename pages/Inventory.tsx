import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDisclosure } from '../hooks/useDisclosure';
import { useOpenFromQuery } from '../hooks/useOpenFromQuery';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { AlertTriangle, Battery, Calculator, Copy, Edit, Instagram, MessageCircle, Plus, RotateCcw, Search, Smartphone, Tag, X } from 'lucide-react';
import { useToast } from '../components/ui/ToastProvider';
import { useAsyncHandler } from '../hooks/useAsyncHandler';
import { useData } from '../services/dataContext';
import { Condition, Customer, PaymentMethod, ReservationTradeIn, StockItem, StockStatus } from '../types';
import { StockFormModal } from '../components/StockFormModal';
import { StockReservationModal } from '../components/StockReservationModal';
import { AddCustomerModal } from '../components/AddCustomerModal';
import Banner from '../components/ui/Banner';
import Modal from '../components/ui/Modal';
import DesktopContextMenuHost from '../components/ui/DesktopContextMenu';
import Pagination from '../components/ui/Pagination';
import type { ContextMenuAction } from '../components/ui/contextMenuCore';
import { trackUxEvent } from '../services/telemetry';
import { iosFastEase, iosSpring, iosStagger } from '../components/motion/transitions';
import { useDesktopContextMenu } from '../hooks/useDesktopContextMenu';
import { useIsMobileViewport } from '../hooks/useIsMobileViewport';
import { usePaginatedRows } from '../hooks/usePaginatedRows';
import { ERP_COMPACT_CONTENT_MAX_WIDTH } from '../lib/erpResponsive';
import { DEFAULT_CARD_FEE_SETTINGS } from '../utils/cardFees';
import { formatCurrencyBRL } from '../utils/inputMasks';
import { ObservationsList } from '../components/ObservationsList';
import { ReservationSummary } from '../components/ReservationSummary';
import { supportsDeviceRam } from '../components/stock-form/stockDeviceOptions';
import { usePermissions } from '../contexts/PermissionsContext';
import { useAuth } from '../contexts/AuthContext';
import { resolveReservationSellerName } from '../utils/reservations';
import { sendReservationWhatsApp } from '../utils/sendReservationWhatsApp';
import { asWhatsAppSendError, whatsAppSendErrorToastText } from '../utils/whatsappSendError';
import type { ReservationMessageResult } from '../components/StockReservationModal';
import {
  compareStockItemsForDisplay,
  formatCapacityGb,
  getReservationSummary,
  listCapacityOptions,
  isReservationExpired as getIsReservationExpired,
  resolveDefaultShareScope,
  selectInventoryFacetItems,
  selectInventoryRows,
  type ShareChannel
} from './inventory/inventoryViewModel';
import ShareStockSheet from './inventory/ShareStockSheet';
import { reservationTradeInFromSimulation, type SimulatedTradeIn } from '../lib/reservationTradeIn';
import { releaseReservationFromPdvDraft, writePdvDraft } from './pdv/pdvDraft';
import { buildReservationTradeIns } from './pdv/reservationTradeIns';

export { buildStockShareText } from './inventory/inventoryViewModel';

const DEFAULT_LIST_STATUSES: StockStatus[] = [StockStatus.AVAILABLE];
const DEFAULT_RESERVED_STATUSES: StockStatus[] = [StockStatus.RESERVED];
const DEFAULT_PREP_STATUSES: StockStatus[] = [StockStatus.PREPARATION];
const COMPLETE_SHARE_STOCK_STATUSES = new Set([StockStatus.AVAILABLE]);
const RESERVATION_DEPOSIT_PAYMENT_TYPES = new Set<PaymentMethod['type']>(['Pix', 'Dinheiro', 'Cartão', 'Cartão Débito']);
const INVENTORY_PAGE_SIZE_MOBILE = 12;
const INVENTORY_PAGE_SIZE_DESKTOP = 30;
const StockSimulatorModal = lazy(() => import('../components/StockSimulatorModal').then((module) => ({ default: module.StockSimulatorModal })));
const StockDetailsModal = lazy(() => import('../components/StockDetailsModal').then((module) => ({ default: module.StockDetailsModal })));

const Inventory: React.FC = () => {
  const {
    stock,
    removeStockItem,
    updateStockItem,
    reserveStockItem,
    releaseStockReservation,
    findOrCreateCustomer,
    customers = [],
    sellers = [],
    stores,
    cardFeeSettings = DEFAULT_CARD_FEE_SETTINGS,
    reservationMessageSettings,
    updateReservationMessageSettings,
    simulatorTradeInValues,
    simulatorTradeInAdjustments,
  } = useData();
  const toast = useToast();
  const run = useAsyncHandler();
  const reducedMotion = useReducedMotion();
  const isMobile = useIsMobileViewport(ERP_COMPACT_CONTENT_MAX_WIDTH);
  const { can } = usePermissions();
  const { role: authRole, profile: authProfile } = useAuth();
  const canEditInventory = can('inventory', 'editable');
  const canDeleteInventory = can('inventory', 'deletable');
  // Reservar/liberar/vender reservado não exige poder editar o cadastro do
  // aparelho: são ações de venda, liberadas por padrão também para o vendedor.
  const canManageReservations = can('inventory_reserve', 'editable');
  // Estornar o sinal tira dinheiro do caixa, então tem chave própria: o gerente
  // a tem por padrão (resolve a desistência no balcão) sem ganhar o Financeiro
  // inteiro, e quem já edita o Financeiro (admin) continua podendo estornar.
  const canRefundReservationDeposit = can('inventory_reserve_refund', 'editable') || can('finance', 'editable');
  // O botão leva direto ao PDV: sem acesso ao PDV a venda não se conclui.
  const canSellReserved = canManageReservations && can('pdv', 'visible');
  // Só admin grava o texto padrão da mensagem automática (é a RLS da tabela).
  const canEditReservationMessageTemplate = authRole === 'admin';
  const contextMenu = useDesktopContextMenu();

  const { isOpen: isModalOpen, open: openModal, close: closeModal } = useDisclosure();
  const [selectedEditItem, setSelectedEditItem] = useState<StockItem | undefined>(undefined);
  const [selectedDetailItem, setSelectedDetailItem] = useState<StockItem | undefined>(undefined);
  const [selectedReservationItem, setSelectedReservationItem] = useState<StockItem | undefined>(undefined);
  const [reservationInitialTradeIn, setReservationInitialTradeIn] = useState<ReservationTradeIn | null>(null);
  const { isOpen: isDetailsOpen, open: openDetails, close: closeDetails } = useDisclosure();
  const { isOpen: isReservationModalOpen, open: openReservationModal, close: closeReservationModal } = useDisclosure();
  const { isOpen: isCustomerModalOpen, open: openCustomerModal, close: closeCustomerModal } = useDisclosure();
  const [isSendingToSale, setIsSendingToSale] = useState(false);
  const [isSavingReservation, setIsSavingReservation] = useState(false);
  const [isReleasingReservation, setIsReleasingReservation] = useState(false);
  const [reservationReleaseItem, setReservationReleaseItem] = useState<StockItem | null>(null);
  const [reservationDraftCustomers, setReservationDraftCustomers] = useState<Customer[]>([]);
  const [reservationCustomerToSelectId, setReservationCustomerToSelectId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'list' | 'reserved' | 'prep' | 'custom'>('list');
  const [searchTerm, setSearchTerm] = useState('');

  const [statusFilter, setStatusFilter] = useState<StockStatus[]>(DEFAULT_LIST_STATUSES);
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [conditionFilter, setConditionFilter] = useState<Condition | 'all'>(() => {
    const saved = localStorage.getItem('inventory:condition:v1');
    return (saved as Condition | 'all') || 'all';
  });
  const [storeFilter, setStoreFilter] = useState<string>('all');
  const [capacityFilter, setCapacityFilter] = useState<number | null>(null);

  const quickStoreFilters = useMemo(() => {
    const options: { id: string; label: string }[] = [{ id: 'all', label: 'Geral' }];
    stores.forEach((store) => {
      options.push({
        id: store.id,
        label: store.name || store.city || 'Loja'
      });
    });
    return options;
  }, [stores]);

  useEffect(() => {
    if (storeFilter !== 'all' && !storeFilter.startsWith('city:')) {
      const exists = stores.some((store) => store.id === storeFilter);
      if (!exists && stores.length > 0) {
        setStoreFilter('all');
      }
    }
  }, [stores, storeFilter]);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [shareChannel, setShareChannel] = useState<ShareChannel>('whatsapp');
  const [isShareSheetOpen, setIsShareSheetOpen] = useState(false);
  const [isPickingShareDevices, setIsPickingShareDevices] = useState(false);
  const [shareSelectedIds, setShareSelectedIds] = useState<string[]>([]);
  const isPreparationTab = activeTab === 'prep';

  useEffect(() => {
    localStorage.setItem('inventory:condition:v1', conditionFilter);
  }, [conditionFilter]);

  const filteredStock = useMemo(() => {
    return selectInventoryRows({
      stock,
      search: searchTerm,
      statuses: statusFilter,
      condition: conditionFilter,
      storeId: storeFilter,
      stores,
      ignoreCondition: isPreparationTab,
      capacityGb: capacityFilter,
      now: new Date()
    });
  }, [stock, searchTerm, statusFilter, conditionFilter, storeFilter, stores, isPreparationTab, capacityFilter]);

  const capacityOptions = useMemo(() => listCapacityOptions(
    selectInventoryFacetItems({
      stock,
      statuses: statusFilter,
      condition: conditionFilter,
      storeId: storeFilter,
      stores,
      ignoreCondition: isPreparationTab
    }),
    capacityFilter
  ), [stock, statusFilter, conditionFilter, storeFilter, stores, isPreparationTab, capacityFilter]);

  const completeShareStock = useMemo(
    () => stock.filter((item) => COMPLETE_SHARE_STOCK_STATUSES.has(item.status)).sort(compareStockItemsForDisplay),
    [stock]
  );

  const tableSummary = useMemo(() => {
    const totalPurchase = filteredStock.reduce((acc, item) => {
      const extraCosts = item.costs?.reduce((sum, cost) => sum + cost.amount, 0) || 0;
      return acc + item.purchasePrice + extraCosts;
    }, 0);
    const totalSell = filteredStock.reduce((acc, item) => acc + item.sellPrice, 0);
    return {
      totalItems: filteredStock.length,
      totalPurchase,
      totalSell,
      potentialProfit: totalSell - totalPurchase
    };
  }, [filteredStock]);

  const reservationCustomers = useMemo(() => {
    const byId = new Map<string, Customer>();
    customers.forEach((customer) => byId.set(customer.id, customer));
    reservationDraftCustomers.forEach((customer) => byId.set(customer.id, customer));
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [customers, reservationDraftCustomers]);
  const inventoryPageSize = isMobile ? INVENTORY_PAGE_SIZE_MOBILE : INVENTORY_PAGE_SIZE_DESKTOP;
  const inventoryPagination = usePaginatedRows(filteredStock, {
    pageSize: inventoryPageSize,
    resetKey: `${activeTab}|${searchTerm}|${statusFilter.join(',')}|${conditionFilter}|${storeFilter}|${capacityFilter ?? 'all'}|${isMobile ? 'mobile' : 'desktop'}`,
  });

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string }> = [];
    const isDefaultStatus =
      (activeTab === 'list' &&
        statusFilter.length === DEFAULT_LIST_STATUSES.length &&
        DEFAULT_LIST_STATUSES.every((status) => statusFilter.includes(status))) ||
      (activeTab === 'reserved' &&
        statusFilter.length === DEFAULT_RESERVED_STATUSES.length &&
        DEFAULT_RESERVED_STATUSES.every((status) => statusFilter.includes(status))) ||
      (activeTab === 'prep' &&
        statusFilter.length === DEFAULT_PREP_STATUSES.length &&
        DEFAULT_PREP_STATUSES.every((status) => statusFilter.includes(status)));

    if (!isPreparationTab && conditionFilter !== 'all') chips.push({ key: 'condition', label: `Condição: ${conditionFilter}` });
    if (storeFilter !== 'all') {
      if (storeFilter.startsWith('city:')) {
        const city = storeFilter.replace('city:', '');
        const cityLabel = city.charAt(0).toUpperCase() + city.slice(1);
        chips.push({ key: 'store', label: `Loja: ${cityLabel}` });
      } else {
        const storeName = stores.find((store) => store.id === storeFilter)?.name || 'Loja';
        chips.push({ key: 'store', label: `Loja: ${storeName}` });
      }
    }
    if (capacityFilter !== null) chips.push({ key: 'capacity', label: `Armazenamento: ${formatCapacityGb(capacityFilter)}` });
    if (!isDefaultStatus) {
      statusFilter.forEach((status) => {
        chips.push({ key: `status:${status}`, label: `Status: ${status}` });
      });
    }
    return chips;
  }, [conditionFilter, storeFilter, capacityFilter, statusFilter, stores, activeTab, isPreparationTab]);

  useEffect(() => {
    trackUxEvent({
      name: 'inventory_filter_applied',
      screen: 'Inventory',
      metadata: {
        search: searchTerm.length > 0,
        statusCount: statusFilter.length,
        hasCondition: !isPreparationTab && conditionFilter !== 'all',
        hasStore: storeFilter !== 'all',
        hasCapacity: capacityFilter !== null
      },
      ts: new Date().toISOString()
    });
  }, [searchTerm, statusFilter, conditionFilter, storeFilter, capacityFilter, isPreparationTab]);

  const getStoreName = (storeId: string) => stores.find((store) => store.id === storeId)?.name || 'Loja';
  const shareSelectedItems = useMemo(
    () => stock.filter((item) => shareSelectedIds.includes(item.id)),
    [stock, shareSelectedIds]
  );
  const shareSelectedCount = shareSelectedItems.length;
  const shareSelectedLabel = `${shareSelectedCount} ${shareSelectedCount === 1 ? 'selecionado' : 'selecionados'}`;
  const hasActiveShareFilters = searchTerm.trim().length > 0 || activeFilterChips.length > 0 || activeTab !== 'list';
  const shareInitialScope = resolveDefaultShareScope({
    selectedCount: shareSelectedCount,
    filteredCount: filteredStock.length,
    hasActiveFilters: hasActiveShareFilters
  });
  const areAllVisibleSelected = filteredStock.length > 0 && filteredStock.every((item) => shareSelectedIds.includes(item.id));

  useEffect(() => {
    const existingStockIds = new Set(stock.map((item) => item.id));
    setShareSelectedIds((current) => {
      const stillExisting = current.filter((id) => existingStockIds.has(id));
      return stillExisting.length === current.length ? current : stillExisting;
    });
  }, [stock]);

  const openShareSheet = (channel: ShareChannel) => {
    setShareChannel(channel);
    setIsShareSheetOpen(true);
  };

  const startPickingShareDevices = () => {
    setIsShareSheetOpen(false);
    setIsPickingShareDevices(true);
  };

  const finishPickingShareDevices = () => {
    setIsPickingShareDevices(false);
    setIsShareSheetOpen(true);
  };

  const cancelPickingShareDevices = () => {
    setIsPickingShareDevices(false);
    setShareSelectedIds([]);
  };

  const handleShareDelivered = () => {
    setIsShareSheetOpen(false);
    setIsPickingShareDevices(false);
    setShareSelectedIds([]);
  };

  const toggleShareDevice = (itemId: string) => {
    setShareSelectedIds((current) => (
      current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId]
    ));
  };

  const toggleAllVisibleShareDevices = () => {
    const visibleIds = new Set(filteredStock.map((item) => item.id));
    setShareSelectedIds((current) => (
      areAllVisibleSelected
        ? current.filter((id) => !visibleIds.has(id))
        : [...current, ...filteredStock.map((item) => item.id).filter((id) => !current.includes(id))]
    ));
  };

  const sharePickingFloatingBanner = typeof document === 'undefined'
    ? null
    : createPortal(
      <AnimatePresence initial={false}>
        {isPickingShareDevices && (
          <m.div
            aria-label="Banner flutuante da seleção para compartilhar"
            initial={reducedMotion ? false : { opacity: 0, y: -18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            transition={iosFastEase}
            className="fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+5.75rem)] z-50 px-3 sm:px-6"
          >
            <div className="relative mx-auto max-w-3xl rounded-ios-lg border border-brand-200 bg-white/95 p-3 shadow-[0_14px_44px_rgba(15,23,42,0.22),0_0_28px_rgba(59,130,246,0.22)] backdrop-blur-xl dark:border-brand-800 dark:bg-surface-dark-100/95">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold app-text-primary" aria-live="polite">{shareSelectedLabel}</p>
                    <p className="text-xs app-text-muted">Toque nos aparelhos. Busca e filtros não desmarcam nada.</p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelPickingShareDevices}
                    className="min-h-[44px] shrink-0 px-2 text-ios-caption font-semibold text-brand-700 dark:text-brand-300 sm:hidden"
                  >
                    Cancelar
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <button
                    type="button"
                    onClick={cancelPickingShareDevices}
                    className="ios-button-secondary hidden min-h-[44px] px-3 text-ios-caption sm:inline-flex sm:items-center"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={toggleAllVisibleShareDevices}
                    disabled={filteredStock.length === 0}
                    className="ios-button-secondary min-h-[44px] px-3 text-ios-caption disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {areAllVisibleSelected ? 'Desmarcar os da tela' : `Marcar os da tela (${filteredStock.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={finishPickingShareDevices}
                    disabled={shareSelectedCount === 0}
                    title={shareSelectedCount === 0 ? 'Marque pelo menos um aparelho' : undefined}
                    className="ios-button-primary min-h-[44px] px-4 text-ios-caption disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Continuar
                  </button>
                </div>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>,
      document.body
    );

  const getBatteryBadgeClass = (batteryHealth: number | null) => {
    if (batteryHealth === null) return 'app-text-muted';
    if (batteryHealth > 89) return 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300';
    if (batteryHealth > 79) return 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300';
    return 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300';
  };
  const isReservationExpired = (item: StockItem) => getIsReservationExpired(item, new Date());

  // O conteúdo da célula vive dentro de um <button> com aria-label, e aria-label
  // SUBSTITUI o conteúdo interno para leitores de tela — sem isto, quem usa leitor de
  // tela ouve só o modelo e perde cliente, vendedor, prazo e sinal da reserva.
  const describeReservationForScreenReader = (item: StockItem): string =>
    item.status === StockStatus.RESERVED && item.reservation
      ? `. Reserva: ${getReservationSummary(item, sellers)}`
      : '';

  const openNewModal = () => {
    if (!canEditInventory) return;
    setSelectedEditItem(undefined);
    openModal();
  };
  useOpenFromQuery('novo', openNewModal, canEditInventory);

  const openEditModal = (item: StockItem) => {
    if (!canEditInventory) return;
    setSelectedEditItem(item);
    openModal();
  };

  const openDetailsModal = (item: StockItem) => {
    setSelectedDetailItem(item);
    openDetails();
    setInlineError(null);
    trackUxEvent({
      name: 'inventory_item_opened',
      screen: 'Inventory',
      metadata: { itemId: item.id, status: item.status },
      ts: new Date().toISOString()
    });
  };

  const renderShareButton = (channel: ShareChannel) => {
    const Icon = channel === 'whatsapp' ? MessageCircle : Instagram;
    return (
      <button
        type="button"
        onClick={() => openShareSheet(channel)}
        className="ios-button-secondary inline-flex items-center justify-center gap-2 w-full sm:w-auto"
        aria-haspopup="dialog"
      >
        <Icon size={17} />
        {channel === 'whatsapp' ? 'WhatsApp' : 'Instagram'}
      </button>
    );
  };

  const handleDelete = async (id: string) => {
    if (!canDeleteInventory) {
      toast.error('Voce nao tem permissao para excluir aparelhos.');
      return;
    }

    await run(async () => {
      await removeStockItem(id);
      closeModal();
      setSelectedEditItem(undefined);
      toast.success('Aparelho excluído.');
    }, 'Não foi possível excluir o aparelho.');
  };

  const handleSendToSale = async () => {
    if (!selectedDetailItem || selectedDetailItem.status !== StockStatus.PREPARATION) return;

    setIsSendingToSale(true);
    try {
      await updateStockItem(selectedDetailItem.id, { status: StockStatus.AVAILABLE });
      closeDetails();
      setSelectedDetailItem(undefined);
      setActiveTab('list');
      setStatusFilter(DEFAULT_LIST_STATUSES);
      setInlineError(null);
      trackUxEvent({
        name: 'inventory_sent_to_sale',
        screen: 'Inventory',
        metadata: { itemId: selectedDetailItem.id },
        ts: new Date().toISOString()
      });
      toast.success('Aparelho enviado para disponíveis.');
    } catch (error: any) {
      setInlineError(error?.message || 'Não foi possível enviar o aparelho para venda.');
      toast.error(error?.message || 'Não foi possível enviar o aparelho para venda.');
    } finally {
      setIsSendingToSale(false);
    }
  };

  const openReserveModal = (item: StockItem) => {
    if (!canManageReservations) return;
    setReservationCustomerToSelectId(null);
    setReservationInitialTradeIn(null);
    setSelectedReservationItem(item);
    openReservationModal();
  };

  const reserveWithSimulation = (item: StockItem, tradeIns: SimulatedTradeIn[]) => {
    // A simulação pode ter ficado aberta enquanto outro vendedor reservava ou vendia.
    const currentItem = stock.find((entry) => entry.id === item.id);
    if (currentItem?.status !== StockStatus.AVAILABLE) {
      toast.error('Este aparelho não está mais disponível para reserva.');
      return;
    }
    setIsSimulatorOpen(false);
    closeDetails();
    setSelectedDetailItem(undefined);
    openReserveModal(currentItem);
    setReservationInitialTradeIn(reservationTradeInFromSimulation(tradeIns));
  };

  const handleCloseReservationModal = () => {
    if (isSavingReservation) return;
    closeReservationModal();
    setReservationInitialTradeIn(null);
    setReservationCustomerToSelectId(null);
    setSelectedReservationItem(undefined);
  };

  const handleReservationCustomerAdded = (customerId: string, customer?: Customer) => {
    if (customer) {
      setReservationDraftCustomers((prev) => (
        prev.some((entry) => entry.id === customer.id)
          ? prev.map((entry) => (entry.id === customer.id ? customer : entry))
          : [...prev, customer]
      ));
    }
    setReservationCustomerToSelectId(customerId);
    closeCustomerModal();
  };

  const reservationStoreName = useMemo(() => (
    stores.find((store) => store.id === selectedReservationItem?.storeId)?.name || null
  ), [selectedReservationItem, stores]);

  // Reserva nova ainda não tem vendedor (o RPC resolve pelo auth.uid()), então a
  // prévia usa o vendedor do próprio usuário logado.
  const reservationSellerName = useMemo(() => (
    resolveReservationSellerName(selectedReservationItem?.reservation, sellers)
      || sellers.find((seller) => seller.id === authProfile?.sellerId)?.name
      || null
  ), [authProfile, selectedReservationItem, sellers]);

  const handleSaveReservationMessageTemplate = async (template: string) => {
    await updateReservationMessageSettings({
      template,
      sendByDefault: reservationMessageSettings?.sendByDefault !== false
    });
  };

  const sendReservationConfirmation = async (
    item: StockItem,
    input: Parameters<typeof reserveStockItem>[1],
    content: string
  ) => {
    // A reserva já está salva neste ponto: falha de envio vira aviso, nunca
    // desfaz nem esconde o sucesso da reserva.
    try {
      await sendReservationWhatsApp({
        phone: input.customerPhone,
        storeId: item.storeId,
        content,
        customerName: input.customerName,
        reservationId: item.reservation?.id,
        stockItemId: item.id
      });
      toast.success('Mensagem enviada ao cliente.');
    } catch (error: unknown) {
      const failure = asWhatsAppSendError(error, input.customerPhone);
      toast.error(whatsAppSendErrorToastText(failure), {
        title: 'Reserva salva, mensagem não enviada',
        durationMs: 8000
      });
    }
  };

  const handleSaveReservation = async (
    input: Parameters<typeof reserveStockItem>[1],
    message: ReservationMessageResult
  ) => {
    if (!selectedReservationItem || !canManageReservations) return;
    setIsSavingReservation(true);
    try {
      if (selectedReservationItem.reservation?.id) {
        await reserveStockItem(selectedReservationItem.id, input);
        toast.success('Reserva atualizada.');
      } else {
        await reserveStockItem(selectedReservationItem.id, input);
        setActiveTab('reserved');
        setStatusFilter(DEFAULT_RESERVED_STATUSES);
        toast.success('Aparelho reservado.');
      }
      if (message.send) {
        await sendReservationConfirmation(selectedReservationItem, input, message.content);
      }
      closeReservationModal();
      setReservationInitialTradeIn(null);
      closeDetails();
      setReservationCustomerToSelectId(null);
      setSelectedReservationItem(undefined);
      setSelectedDetailItem(undefined);
    } catch (error: any) {
      toast.error(error?.message || 'Não foi possível salvar a reserva.');
    } finally {
      setIsSavingReservation(false);
    }
  };

  const requestReleaseReservation = (item: StockItem) => {
    if (!canManageReservations) return;
    setReservationReleaseItem(item);
  };

  const closeReleaseReservationModal = () => {
    if (isReleasingReservation) return;
    setReservationReleaseItem(null);
  };

  const handleReleaseReservation = async (item: StockItem, refundDeposit: boolean) => {
    if (!canManageReservations) return;
    if (refundDeposit && !canRefundReservationDeposit) {
      toast.error('Voce nao tem permissao para estornar o sinal da reserva.');
      return;
    }
    setIsReleasingReservation(true);
    try {
      await releaseStockReservation(item.id, { refundDeposit });
      // O rascunho do "Vender reservado" carrega o sinal já pago; com a reserva
      // liberada esse pagamento deixa de existir e não pode voltar no PDV.
      const draftInvalidated = releaseReservationFromPdvDraft(window.localStorage, {
        stockItemId: item.id,
        reservationId: item.reservation?.id
      });
      setReservationReleaseItem(null);
      closeDetails();
      setSelectedDetailItem(undefined);
      toast.success(refundDeposit ? 'Reserva cancelada com estorno do sinal.' : 'Reserva cancelada com sinal retido.');
      if (draftInvalidated) {
        toast.info('O rascunho de venda deste aparelho foi descartado.');
      }
    } catch (error: any) {
      toast.error(error?.message || 'Não foi possível liberar a reserva.');
    } finally {
      setIsReleasingReservation(false);
    }
  };

  const copyText = async (text: string, successMessage: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      toast.success(successMessage);
    } catch {
      toast.error('Não foi possível copiar.');
    }
  };

  const buildInventoryContextSummary = (item: StockItem): string => {
    const details = [item.model, supportsDeviceRam(item.type) && item.ram ? `${item.ram} RAM` : null, item.capacity, item.color].filter(Boolean).join(' · ');
    return [
      details,
      `Estado: ${item.condition}`,
      `Status: ${item.status}`,
      `Loja: ${getStoreName(item.storeId)}`,
      item.imei ? `IMEI/Serial: ${item.imei}` : null,
      `Venda: ${formatCurrencyBRL(item.sellPrice)}`,
    ].filter(Boolean).join('\n');
  };

  const buildInventoryContextActions = (item: StockItem): ContextMenuAction[] => {
    const actions: ContextMenuAction[] = [
      {
        id: 'details',
        label: 'Ver detalhes',
        icon: <Smartphone size={16} />,
        onSelect: () => openDetailsModal(item),
      },
    ];

    if (canEditInventory) {
      actions.push({
        id: 'edit',
        label: 'Editar',
        icon: <Edit size={16} />,
        onSelect: () => openEditModal(item),
      });
    }

    if (canManageReservations) {
      if (item.status === StockStatus.AVAILABLE) {
        actions.push({
          id: 'reserve',
          label: 'Reservar',
          icon: <Tag size={16} />,
          onSelect: () => openReserveModal(item),
        });
      }

      if (item.status === StockStatus.RESERVED) {
        if (canSellReserved) {
          actions.push({
            id: 'sell_reserved',
            label: 'Vender reservado',
            icon: <Tag size={16} />,
            onSelect: () => void handleSellReserved(item),
          });
        }
        actions.push({
          id: 'release',
          label: 'Liberar reserva',
          icon: <RotateCcw size={16} />,
          onSelect: () => requestReleaseReservation(item),
        });
      }
    }

    if (isPickingShareDevices) {
      actions.push({
        id: 'special-share-toggle',
        label: shareSelectedIds.includes(item.id) ? 'Desmarcar para compartilhar' : 'Marcar para compartilhar',
        icon: <MessageCircle size={16} />,
        separatorBefore: true,
        onSelect: () => toggleShareDevice(item.id),
      });
    }

    if (item.imei) {
      actions.push({
        id: 'copy-imei',
        label: 'Copiar IMEI/Serial',
        icon: <Copy size={16} />,
        separatorBefore: !isPickingShareDevices,
        onSelect: () => void copyText(item.imei || '', 'IMEI/Serial copiado.'),
      });
    }

    actions.push({
      id: 'copy-summary',
      label: 'Copiar resumo',
      icon: <Copy size={16} />,
      onSelect: () => void copyText(buildInventoryContextSummary(item), 'Resumo copiado.'),
    });

    return actions;
  };

  const buildReservationDepositPayment = (item: StockItem): PaymentMethod | null => {
    const reservation = item.reservation;
    if (
      !reservation?.id ||
      !reservation.depositTransactionId ||
      typeof reservation.depositAmount !== 'number' ||
      reservation.depositAmount <= 0 ||
      !reservation.depositPaymentMethod ||
      !RESERVATION_DEPOSIT_PAYMENT_TYPES.has(reservation.depositPaymentMethod as PaymentMethod['type'])
    ) {
      return null;
    }

    const type = reservation.depositPaymentMethod as PaymentMethod['type'];
    return {
      type,
      amount: reservation.depositAmount,
      account: type === 'Dinheiro' ? 'Cofre' : 'Conta Bancária',
      source: 'reservation_deposit',
      reservationId: reservation.id,
      reservationDepositTransactionId: reservation.depositTransactionId
    };
  };

  const handleSellReserved = async (item: StockItem) => {
    if (!canSellReserved) {
      toast.error('Voce nao tem permissao para vender um aparelho reservado.');
      return;
    }
    const reservation = item.reservation;
    const reservationDepositPayment = buildReservationDepositPayment(item);

    let selectedClient: string | undefined;
    if (reservation?.customerName?.trim()) {
      try {
        const customer = await findOrCreateCustomer({
          name: reservation.customerName,
          phone: reservation.customerPhone || ''
        });
        selectedClient = customer.id;
      } catch {
        toast.error('Não foi possível vincular o cliente da reserva. Selecione o cliente manualmente no PDV.');
      }
    }

    writePdvDraft(window.localStorage, {
      selectedStore: item.storeId,
      selectedClient,
      cartItemIds: [item.id],
      productConditionFilter: item.condition,
      payments: reservationDepositPayment ? [reservationDepositPayment] : [],
      draftTradeIns: buildReservationTradeIns(reservation, item.storeId),
      negotiatedPriceInput: item.sellPrice.toFixed(2)
    });

    if (
      !reservationDepositPayment &&
      reservation &&
      typeof reservation.depositAmount === 'number' &&
      reservation.depositAmount > 0
    ) {
      toast.error(
        `O sinal de R$ ${reservation.depositAmount.toLocaleString('pt-BR')} da reserva não pôde ser anexado automaticamente (forma "${reservation.depositPaymentMethod || 'não informada'}"). Confira o abatimento no PDV.`
      );
    }

    window.location.hash = '#/pdv/nova-venda';
  };

  const handleAddToInUse = async () => {
    if (!selectedEditItem) return;
    if (!canEditInventory) {
      toast.error('Voce nao tem permissao para editar aparelhos.');
      return;
    }

    try {
      await updateStockItem(selectedEditItem.id, { status: StockStatus.IN_USE });
      closeModal();
      setSelectedEditItem(undefined);
      setInlineError(null);
      trackUxEvent({
        name: 'inventory_sent_to_in_use',
        screen: 'Inventory',
        metadata: { itemId: selectedEditItem.id },
        ts: new Date().toISOString()
      });
      toast.success('Aparelho movido para Em Uso.');
    } catch (error: any) {
      setInlineError(error?.message || 'Não foi possível mover o aparelho para Em Uso.');
      toast.error(error?.message || 'Não foi possível mover o aparelho para Em Uso.');
    }
  };

  return (
    <div className={`inventory-page space-y-5 md:space-y-6 max-w-7xl mx-auto ${isPickingShareDevices ? 'pt-28 sm:pt-24' : ''}`}>
      <div className="inventory-header flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4">
        <div>
          <h2 className="app-page-title">Estoque</h2>
          <p className="app-page-subtitle">
            Gerencie seu inventario
          </p>
        </div>
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row md:w-auto">
          <button
            type="button"
            onClick={() => setIsSimulatorOpen(true)}
            className="ios-button-secondary flex items-center gap-2 w-full md:w-auto justify-center"
          >
            <Calculator size={20} />
            Simulador
          </button>
          {canEditInventory && (
            <button onClick={openNewModal} className="ios-button-primary flex items-center gap-2 w-full md:w-auto justify-center">
              <Plus size={20} />
              Adicionar Aparelho
            </button>
          )}
        </div>
      </div>

      <div className="inventory-toolbar space-y-3">
        <div className="inventory-filter-row grid gap-2 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="ios-segmented-control inventory-segment-strip">
            <button
              type="button"
              onClick={() => {
                setActiveTab('list');
                setStatusFilter(DEFAULT_LIST_STATUSES);
              }}
              className={`ios-segment ${activeTab === 'list' ? 'ios-segment-active' : ''}`}
            >
              Disponíveis
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('reserved');
                setStatusFilter(DEFAULT_RESERVED_STATUSES);
              }}
              className={`ios-segment ${activeTab === 'reserved' ? 'ios-segment-active' : ''}`}
            >
              Reservado
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('prep');
                setStatusFilter(DEFAULT_PREP_STATUSES);
                setConditionFilter('all');
              }}
              className={`ios-segment ${activeTab === 'prep' ? 'ios-segment-active' : ''}`}
            >
              Em Preparação
            </button>
          </div>

          <div className="ios-segmented-control inventory-segment-strip">
            {quickStoreFilters.map((storeOption) => (
              <button
                key={storeOption.id}
                type="button"
                onClick={() => setStoreFilter(storeOption.id)}
                className={`ios-segment ${storeFilter === storeOption.id ? 'ios-segment-active' : ''}`}
              >
                {storeOption.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`inventory-filter-row grid gap-2 ${isPreparationTab ? 'md:grid-cols-1' : 'md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.4fr)]'}`}>
          {!isPreparationTab && (
            <div className="ios-segmented-control inventory-segment-strip">
              <button
                type="button"
                onClick={() => setConditionFilter('all')}
                className={`ios-segment ${conditionFilter === 'all' ? 'ios-segment-active' : ''}`}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setConditionFilter(Condition.NEW)}
                className={`ios-segment ${conditionFilter === Condition.NEW ? 'ios-segment-active' : ''}`}
              >
                Novo
              </button>
              <button
                type="button"
                onClick={() => setConditionFilter(Condition.USED)}
                className={`ios-segment ${conditionFilter === Condition.USED ? 'ios-segment-active' : ''}`}
              >
                Seminovo
              </button>
            </div>
          )}

          <div className="app-search-wrap flex-1 group">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 app-search-icon pointer-events-none" size={18} />
            <input
              type="search"
              aria-label="Buscar no estoque"
              placeholder="Ex.: 13 256 azul, ou IMEI"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="ios-input pl-10 transition-all focus:ring-4 focus:ring-brand-500/15 focus:border-brand-500"
            />
          <AnimatePresence>
            {searchTerm && (
              <m.button
                type="button"
                initial={{ opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.7 }}
                transition={iosFastEase}
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 app-search-clear"
                aria-label="Limpar busca"
              >
                <X size={12} />
              </m.button>
            )}
          </AnimatePresence>
          </div>
        </div>

        {capacityOptions.length > 1 && (
          <div className="inventory-filter-row">
            <div role="group" aria-label="Armazenamento" className="ios-segmented-control inventory-segment-strip">
              {[null, ...capacityOptions].map((capacityGb) => (
                <button
                  key={capacityGb ?? 'all'}
                  type="button"
                  aria-pressed={capacityFilter === capacityGb}
                  onClick={() => setCapacityFilter(capacityGb)}
                  className={`ios-segment whitespace-nowrap ${capacityFilter === capacityGb ? 'ios-segment-active' : ''}`}
                >
                  {capacityGb === null ? 'Qualquer GB' : formatCapacityGb(capacityGb)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div role="group" aria-labelledby="inventory-share-label" className="sm:flex sm:items-center sm:justify-end sm:gap-3">
          <p id="inventory-share-label" className="mb-1.5 text-xs font-semibold app-text-muted sm:mb-0">
            Compartilhar lista de aparelhos
          </p>
          <div className="inventory-share-actions grid grid-cols-2 gap-2 sm:flex sm:flex-row">
            {renderShareButton('whatsapp')}
            {renderShareButton('instagram')}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {activeFilterChips.length > 0 && (
          <m.div
            key="active-filter-chips"
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={iosFastEase}
            className="flex flex-wrap items-center gap-2 overflow-hidden"
          >
            <AnimatePresence initial={false}>
              {activeFilterChips.map((chip) => (
                <m.span
                  key={chip.key}
                  layout
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.85, y: -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.14 } }}
                  transition={iosSpring}
                  className="inline-flex items-center px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800 text-xs font-semibold"
                >
                  {chip.label}
                </m.span>
              ))}
            </AnimatePresence>
            <button
              type="button"
              className="text-xs text-brand-600 font-semibold hover:underline"
              onClick={() => {
                setConditionFilter('all');
                setStoreFilter('all');
                setCapacityFilter(null);
                if (activeTab === 'prep') setStatusFilter(DEFAULT_PREP_STATUSES);
                else if (activeTab === 'reserved') setStatusFilter(DEFAULT_RESERVED_STATUSES);
                else setStatusFilter(DEFAULT_LIST_STATUSES);
                setSearchTerm('');
              }}
            >
              Limpar filtros
            </button>
          </m.div>
        )}
      </AnimatePresence>

      {inlineError && (
        <Banner
          kind="error"
          message={inlineError}
          onClose={() => setInlineError(null)}
          action={{
            label: 'Tentar novamente',
            onClick: () => {
              setInlineError(null);
              if (selectedDetailItem?.status === StockStatus.PREPARATION) {
                void handleSendToSale();
              }
            }
          }}
          className="mb-4"
        />
      )}

      {filteredStock.length === 0 ? (
        <div className="text-center py-16 md:py-20 ios-card">
          <Smartphone size={44} className="mx-auto mb-4 app-text-muted" />
          <h3 className="text-ios-title-3 font-semibold app-text-secondary">
            {stock.length === 0 ? 'Nenhum aparelho cadastrado' : 'Nenhum aparelho encontrado com os filtros atuais'}
          </h3>
          <p className="text-ios-subhead app-text-muted mt-1">
            {stock.length === 0 ? 'Adicione seu primeiro aparelho para começar.' : 'Ajuste filtros ou limpe a busca para visualizar mais itens.'}
          </p>
        </div>
      ) : (
        <div data-testid="inventory-content" className={`flex flex-col gap-4 ${isPickingShareDevices ? 'pt-28 sm:pt-24' : ''}`}>
          {/* No celular os totais ficam depois da lista: o aparelho procurado aparece na primeira dobra. */}
          <div className="inventory-summary-grid order-last md:order-none grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="ios-card p-4">
              <p className="text-ios-caption uppercase tracking-wide app-text-muted">Itens</p>
              <p className="text-2xl font-bold app-text-primary">{tableSummary.totalItems}</p>
            </div>
            <div className="ios-card p-4">
              <p className="text-ios-caption uppercase tracking-wide app-text-muted">Custo Total</p>
              <p className="text-lg font-bold app-text-primary">{formatCurrencyBRL(tableSummary.totalPurchase)}</p>
            </div>
            <div className="ios-card p-4">
              <p className="text-ios-caption uppercase tracking-wide app-text-muted">Venda Total</p>
              <p className="text-lg font-bold app-text-primary">{formatCurrencyBRL(tableSummary.totalSell)}</p>
            </div>
            <div className="ios-card p-4">
              <p className="text-ios-caption uppercase tracking-wide app-text-muted">Lucro Potencial</p>
              <p className={`text-lg font-bold ${tableSummary.potentialProfit >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {formatCurrencyBRL(tableSummary.potentialProfit)}
              </p>
            </div>
          </div>

          {isMobile ? (
            <div className="space-y-3">
              {inventoryPagination.rows.map((item, index) => {
                const batteryHealth = typeof item.batteryHealth === 'number' ? item.batteryHealth : null;
                const batteryBadgeClass = getBatteryBadgeClass(batteryHealth);
                const staggerDelay = Math.min(index, 11) * iosStagger.tight;
                const isShareSelected = shareSelectedIds.includes(item.id);
                return (
                  <m.div
                    key={item.id}
                    onContextMenu={contextMenu.bind(buildInventoryContextActions(item), { label: `Ações de ${item.model}` })}
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ ...iosFastEase, delay: staggerDelay }}
                    className={`ios-card p-4 space-y-3 transition-all ${isPickingShareDevices ? 'border-brand-400 shadow-[0_0_24px_rgba(59,130,246,0.28)]' : ''} ${isShareSelected ? 'bg-brand-50/90 ring-2 ring-brand-400 dark:bg-brand-900/25' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => (isPickingShareDevices ? toggleShareDevice(item.id) : openDetailsModal(item))}
                        className="text-left min-w-0 flex-1 flex items-center gap-3"
                        title={isPickingShareDevices ? 'Marcar para compartilhar' : 'Ver detalhes do aparelho'}
                        aria-label={
                          isPickingShareDevices
                            ? `${isShareSelected ? 'Remover' : 'Selecionar'} ${item.model}`
                            : `Ver detalhes de ${item.model}${describeReservationForScreenReader(item)}`
                        }
                        aria-pressed={isPickingShareDevices ? isShareSelected : undefined}
                      >
                        {item.photos?.[0] ? (
                          <img
                            src={item.photos[0]}
                            alt={`Foto de ${item.model}`}
                            className="w-14 h-14 rounded-ios-lg object-cover shrink-0 border border-gray-200 dark:border-surface-dark-300"
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <span
                            className="w-14 h-14 rounded-ios-lg app-surface-soft flex items-center justify-center shrink-0 app-text-muted"
                            aria-hidden="true"
                          >
                            <Smartphone size={22} />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold app-text-primary truncate">{item.model}</p>
                          <p className="text-xs app-text-muted truncate">
                            {[supportsDeviceRam(item.type) && item.ram ? `${item.ram} RAM` : null, item.capacity, item.color].filter(Boolean).join(' · ') || 'Sem detalhes'}
                          </p>
                        </div>
                      </button>
                      <span className="text-sm font-semibold app-text-primary shrink-0">{formatCurrencyBRL(item.sellPrice)}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={item.condition === Condition.NEW ? 'ios-badge-blue' : 'ios-badge-orange'}>
                        {item.condition}
                      </span>
                      {item.condition === Condition.NEW ? (
                        <span className="ios-badge-blue inline-flex items-center gap-1">
                          <Battery size={12} />
                          100%
                        </span>
                      ) : batteryHealth !== null ? (
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-ios-caption font-semibold ${batteryBadgeClass}`}>
                          <Battery size={12} />
                          {batteryHealth}%
                        </span>
                      ) : (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-ios-caption font-semibold ${batteryBadgeClass}`}>
                          Bateria não informada
                        </span>
                      )}
                      <span className={item.hasBox ? 'ios-badge-blue' : 'ios-badge app-surface-soft app-text-secondary'}>
                        Caixa: {item.hasBox ? 'Sim' : 'Não'}
                      </span>
                      {item.status === StockStatus.RESERVED && (
                        <span className={isReservationExpired(item) ? 'ios-badge bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-300' : 'ios-badge bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'}>
                          {isReservationExpired(item) ? 'Reserva vencida' : 'Reservado'}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs app-text-secondary">
                      <p>Loja: {getStoreName(item.storeId)}</p>
                      <p className="font-mono truncate">IMEI/Serial: {item.imei || '-'}</p>
                    </div>

                    <ObservationsList raw={item.observations} />
                    {item.status === StockStatus.RESERVED && (
                      <ReservationSummary reservation={item.reservation} sellers={sellers} />
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => (isPickingShareDevices ? toggleShareDevice(item.id) : openDetailsModal(item))}
                        className="ios-button-secondary text-xs justify-center"
                        aria-label={
                          isPickingShareDevices
                            ? `${isShareSelected ? 'Remover' : 'Selecionar'} ${item.model}`
                            : `Ver detalhes de ${item.model}${describeReservationForScreenReader(item)}`
                        }
                      >
                        {isPickingShareDevices ? (isShareSelected ? 'Selecionado' : 'Selecionar') : 'Detalhes'}
                      </button>
                      {canManageReservations && item.status === StockStatus.AVAILABLE && (
                        <button
                          type="button"
                          onClick={() => openReserveModal(item)}
                          className="ios-button-secondary text-xs inline-flex items-center justify-center gap-1"
                          aria-label={`Reservar ${item.model}`}
                        >
                          <Tag size={14} />
                          Reservar
                        </button>
                      )}
                      {canSellReserved && item.status === StockStatus.RESERVED && (
                        <button
                          type="button"
                          onClick={() => void handleSellReserved(item)}
                          className="ios-button-primary text-xs inline-flex items-center justify-center gap-1"
                          aria-label={`Vender ${item.model} reservado`}
                          title="Vender reservado"
                        >
                          <Tag size={14} />
                          Vender reservado
                        </button>
                      )}
                      {!canSellReserved && canManageReservations && item.status === StockStatus.RESERVED && (
                        <button
                          type="button"
                          onClick={() => requestReleaseReservation(item)}
                          className="ios-button-secondary text-xs inline-flex items-center justify-center gap-1"
                          aria-label={`Liberar ${item.model}`}
                          title="Liberar para venda"
                        >
                          <RotateCcw size={14} />
                          Liberar
                        </button>
                      )}
                      {canEditInventory && (
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="ios-button-secondary text-xs inline-flex items-center justify-center gap-1"
                          aria-label={`Editar ${item.model}`}
                          title="Editar"
                        >
                          <Edit size={14} />
                          Editar
                        </button>
                      )}
                    </div>
                  </m.div>
                );
              })}
              <Pagination
                page={inventoryPagination.page}
                totalPages={inventoryPagination.totalPages}
                totalItems={inventoryPagination.totalItems}
                pageSize={inventoryPagination.pageSize}
                onPageChange={inventoryPagination.setPage}
                className="rounded-ios-lg border border-gray-200 bg-white dark:border-surface-dark-200 dark:bg-surface-dark-100"
              />
            </div>
          ) : (
            <div className="ios-card overflow-hidden">
              <div className="px-4 py-3 app-table-header flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold app-text-primary">Tabela do Estoque</h3>
                  <p className="text-xs app-text-muted">Toque no dispositivo para abrir os detalhes.</p>
                </div>
                <span className="text-xs app-text-muted whitespace-nowrap">Toque no dispositivo para ver detalhes</span>
              </div>

              <div className="table-scroll-x">
                <table className="w-full">
                  <thead className="app-table-head text-xs uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Dispositivo</th>
                      <th className="hidden lg:table-cell text-left px-4 py-3 font-semibold">Loja</th>
                      <th className="hidden lg:table-cell text-left px-4 py-3 font-semibold">IMEI/Serial</th>
                      <th className="hidden lg:table-cell text-left px-4 py-3 font-semibold">Caixa</th>
                      <th className="text-right px-4 py-3 font-semibold">Venda</th>
                      <th className="text-right px-4 py-3 font-semibold">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="app-table-divider">
                    {inventoryPagination.rows.map((item, index) => {
                      const batteryHealth = typeof item.batteryHealth === 'number' ? item.batteryHealth : null;
                      const batteryBadgeClass = getBatteryBadgeClass(batteryHealth);
                      // Stagger only first 12 rows (visible above the fold) — avoids
                      // delay accumulation on long lists.
                      const staggerDelay = Math.min(index, 11) * iosStagger.tight;
                      const isShareSelected = shareSelectedIds.includes(item.id);
                      return (
                        <m.tr
                          key={item.id}
                          onContextMenu={contextMenu.bind(buildInventoryContextActions(item), { label: `Ações de ${item.model}` })}
                          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ ...iosFastEase, delay: staggerDelay }}
                          whileHover={reducedMotion ? undefined : { backgroundColor: 'rgba(59, 130, 246, 0.04)' }}
                          className={`app-table-row-hover transition-all ${isPickingShareDevices ? 'outline outline-1 -outline-offset-2 outline-brand-300 shadow-[inset_0_0_18px_rgba(59,130,246,0.14)]' : ''} ${isShareSelected ? 'bg-brand-50/80 dark:bg-brand-900/25' : ''}`}
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => (isPickingShareDevices ? toggleShareDevice(item.id) : openDetailsModal(item))}
                              className="text-left group w-full"
                              title={isPickingShareDevices ? 'Marcar para compartilhar' : 'Ver detalhes do aparelho'}
                              aria-label={
                                isPickingShareDevices
                                  ? `${isShareSelected ? 'Remover' : 'Selecionar'} ${item.model}`
                                  : `Ver detalhes de ${item.model}${describeReservationForScreenReader(item)}`
                              }
                              aria-pressed={isPickingShareDevices ? isShareSelected : undefined}
                            >
                              <div className="flex items-start gap-3">
                              {item.photos?.[0] ? (
                                <img
                                  src={item.photos[0]}
                                  alt={`Foto de ${item.model}`}
                                  className="w-12 h-12 rounded-ios-lg object-cover shrink-0 border border-gray-200 dark:border-surface-dark-300"
                                  loading="lazy"
                                  decoding="async"
                                />
                              ) : (
                                <span
                                  className="w-12 h-12 rounded-ios-lg app-surface-soft flex items-center justify-center shrink-0 app-text-muted"
                                  aria-hidden="true"
                                >
                                  <Smartphone size={20} />
                                </span>
                              )}
                              <div className="min-w-0">
                              <p className={`font-semibold app-text-primary group-hover:text-brand-600 truncate ${isShareSelected ? 'text-brand-700 dark:text-brand-200' : ''}`}>{item.model}</p>
                              <p className="text-xs app-text-muted truncate">
                                {[supportsDeviceRam(item.type) && item.ram ? `${item.ram} RAM` : null, item.capacity, item.color].filter(Boolean).join(' · ') || 'Sem detalhes'}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span className={item.condition === Condition.NEW ? 'ios-badge-blue' : 'ios-badge-orange'}>
                                  {item.condition}
                                </span>
                                {item.condition === Condition.NEW ? (
                                  <span className="ios-badge-blue inline-flex items-center gap-1">
                                    <Battery size={12} />
                                    100%
                                  </span>
                                ) : batteryHealth !== null ? (
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-ios-caption font-semibold ${batteryBadgeClass}`}>
                                    <Battery size={12} />
                                    {batteryHealth}%
                                  </span>
                                ) : (
                                  <span className={batteryBadgeClass}>Bateria não informada</span>
                                )}
                                {item.status === StockStatus.RESERVED && (
                                  <span className={isReservationExpired(item) ? 'ios-badge bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-300' : 'ios-badge bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300'}>
                                    {isReservationExpired(item) ? (
                                      <span className="inline-flex items-center gap-1">
                                        <AlertTriangle size={12} />
                                        Reserva vencida
                                      </span>
                                    ) : 'Reservado'}
                                  </span>
                                )}
                              </div>
                              {item.status === StockStatus.RESERVED && (
                                <ReservationSummary
                                  reservation={item.reservation}
                                  sellers={sellers}
                                  className="mt-2"
                                />
                              )}
                              <ObservationsList raw={item.observations} className="mt-1" />
                              </div>
                              </div>
                            </button>
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3 text-sm app-text-secondary">{getStoreName(item.storeId)}</td>
                          <td className="hidden lg:table-cell px-4 py-3 text-sm font-mono app-text-secondary">
                            {item.imei || '-'}
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3">
                            <span className={item.hasBox ? 'ios-badge-blue' : 'ios-badge app-surface-soft app-text-secondary'}>
                              {item.hasBox ? 'Sim' : 'Não'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm font-semibold app-text-primary text-right">
                            {formatCurrencyBRL(item.sellPrice)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex justify-end gap-2">
                              {canManageReservations && item.status === StockStatus.AVAILABLE && (
                                <button
                                  type="button"
                                  onClick={() => openReserveModal(item)}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-ios border border-amber-200 px-3 py-2 text-ios-caption font-semibold text-amber-700 transition-colors hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-900/20"
                                  aria-label={`Reservar ${item.model}`}
                                  title="Reservar"
                                >
                                  <Tag size={14} />
                                  <span className="hidden sm:inline">Reservar</span>
                                </button>
                              )}
                              {canSellReserved && item.status === StockStatus.RESERVED && (
                                <button
                                  type="button"
                                  onClick={() => void handleSellReserved(item)}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-ios border border-brand-200 bg-brand-50 px-3 py-2 text-ios-caption font-semibold text-brand-700 transition-colors hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/30 dark:text-brand-300 dark:hover:bg-brand-900/40"
                                  aria-label={`Vender ${item.model} reservado`}
                                  title="Vender reservado"
                                >
                                  <Tag size={14} />
                                  <span className="hidden sm:inline">Vender reservado</span>
                                </button>
                              )}
                              {!canSellReserved && canManageReservations && item.status === StockStatus.RESERVED && (
                                <button
                                  type="button"
                                  onClick={() => requestReleaseReservation(item)}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-ios border border-amber-200 px-3 py-2 text-ios-caption font-semibold text-amber-700 transition-colors hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300 dark:hover:bg-amber-900/20"
                                  aria-label={`Liberar ${item.model}`}
                                  title="Liberar para venda"
                                >
                                  <RotateCcw size={14} />
                                  <span className="hidden sm:inline">Liberar</span>
                                </button>
                              )}
                              {canEditInventory && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="inline-flex min-h-[44px] items-center gap-1 rounded-ios border border-brand-200 px-3 py-2 text-ios-caption font-semibold text-brand-700 transition-colors hover:bg-brand-50 dark:border-brand-800 dark:text-brand-300 dark:hover:bg-brand-900/20"
                                  aria-label={`Editar ${item.model}`}
                                  title="Editar"
                                >
                                  <Edit size={14} />
                                  <span className="hidden sm:inline">Editar</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </m.tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={inventoryPagination.page}
                totalPages={inventoryPagination.totalPages}
                totalItems={inventoryPagination.totalItems}
                pageSize={inventoryPagination.pageSize}
                onPageChange={inventoryPagination.setPage}
              />
            </div>
          )}
        </div>
      )}

      {sharePickingFloatingBanner}
      <ShareStockSheet
        open={isShareSheetOpen}
        channel={shareChannel}
        initialScope={shareInitialScope}
        hasActiveFilters={hasActiveShareFilters}
        filteredItems={filteredStock}
        availableItems={completeShareStock}
        selectedItems={shareSelectedItems}
        cardFeeSettings={cardFeeSettings}
        onChannelChange={setShareChannel}
        onPickDevices={startPickingShareDevices}
        onClose={() => setIsShareSheetOpen(false)}
        onShared={handleShareDelivered}
      />
      <DesktopContextMenuHost controller={contextMenu} />

      <Suspense fallback={null}>
        {isModalOpen && (
          <StockFormModal
            open={isModalOpen}
            draftContext="inventory"
            initialData={selectedEditItem}
            onClose={() => {
              closeModal();
              setSelectedEditItem(undefined);
            }}
            onSave={() => {
              closeModal();
              setSelectedEditItem(undefined);
            }}
            onDelete={selectedEditItem && canDeleteInventory ? () => handleDelete(selectedEditItem.id) : undefined}
            onAddToInUse={
              selectedEditItem && canEditInventory && selectedEditItem.status !== StockStatus.IN_USE
                ? handleAddToInUse
                : undefined
            }
          />
        )}

        {isSimulatorOpen && (
          <StockSimulatorModal
            open={isSimulatorOpen}
            onClose={() => setIsSimulatorOpen(false)}
            stockItems={completeShareStock}
            simulatorTradeInValues={simulatorTradeInValues}
            simulatorTradeInAdjustments={simulatorTradeInAdjustments}
            cardFeeSettings={cardFeeSettings}
            onReserve={canManageReservations ? reserveWithSimulation : undefined}
          />
        )}

        {isDetailsOpen && (
          <StockDetailsModal
            open={isDetailsOpen}
            item={selectedDetailItem}
            storeName={selectedDetailItem ? getStoreName(selectedDetailItem.storeId) : ''}
            sellers={sellers}
            simulatorTradeInValues={simulatorTradeInValues}
            simulatorTradeInAdjustments={simulatorTradeInAdjustments}
            cardFeeSettings={cardFeeSettings}
            onReserveWithSimulation={canManageReservations ? reserveWithSimulation : undefined}
            onSendToSale={handleSendToSale}
            isSendingToSale={isSendingToSale}
            onEditReservation={
              selectedDetailItem?.status === StockStatus.RESERVED && canManageReservations
                ? () => {
                    if (!selectedDetailItem) return;
                    setSelectedReservationItem(selectedDetailItem);
                    openReservationModal();
                  }
                : undefined
            }
            onReleaseReservation={
              selectedDetailItem?.status === StockStatus.RESERVED && canManageReservations
                ? () => {
                    if (selectedDetailItem) requestReleaseReservation(selectedDetailItem);
                  }
                : undefined
            }
            onSellReserved={
              selectedDetailItem?.status === StockStatus.RESERVED && canSellReserved
                ? () => {
                    if (selectedDetailItem) void handleSellReserved(selectedDetailItem);
                  }
                : undefined
            }
            isReleasingReservation={isReleasingReservation}
            onClose={() => {
              closeDetails();
              setSelectedDetailItem(undefined);
            }}
            onEdit={
              selectedDetailItem && canEditInventory
                ? () => {
                    closeDetails();
                    openEditModal(selectedDetailItem);
                  }
                : undefined
            }
          />
        )}
        {isReservationModalOpen && (
          <StockReservationModal
            open={isReservationModalOpen}
            stockItem={selectedReservationItem}
            initialReservation={selectedReservationItem?.reservation || null}
            initialTradeIn={reservationInitialTradeIn}
            customers={reservationCustomers}
            customerToSelectId={reservationCustomerToSelectId}
            isSaving={isSavingReservation}
            messageTemplate={reservationMessageSettings?.template}
            messageSendByDefault={reservationMessageSettings?.sendByDefault !== false}
            storeName={reservationStoreName}
            sellerName={reservationSellerName}
            onSaveMessageTemplate={canEditReservationMessageTemplate ? handleSaveReservationMessageTemplate : undefined}
            onClose={handleCloseReservationModal}
            onSave={handleSaveReservation}
            onRequestCreateCustomer={openCustomerModal}
          />
        )}
        {isCustomerModalOpen && (
          <AddCustomerModal
            open={isCustomerModalOpen}
            onClose={closeCustomerModal}
            onCustomerAdded={handleReservationCustomerAdded}
          />
        )}
        {reservationReleaseItem && (
          <Modal
            open={!!reservationReleaseItem}
            onClose={closeReleaseReservationModal}
            title="Cancelar reserva"
            size="sm"
            centered
            closeOnBackdrop={!isReleasingReservation}
            footer={
              <div
                className={`grid w-full gap-2 ${
                  canRefundReservationDeposit ? 'sm:grid-cols-[1fr_auto_auto]' : 'sm:grid-cols-[1fr_auto]'
                }`}
              >
                <button
                  type="button"
                  className="ios-button-secondary w-full sm:w-auto sm:justify-self-start"
                  onClick={closeReleaseReservationModal}
                  disabled={isReleasingReservation}
                >
                  Voltar
                </button>
                <button
                  type="button"
                  className={`w-full sm:w-auto ${
                    canRefundReservationDeposit ? 'ios-button-secondary' : 'ios-button-primary'
                  }`}
                  onClick={() => void handleReleaseReservation(reservationReleaseItem, false)}
                  disabled={isReleasingReservation}
                >
                  Reter sinal
                </button>
                {canRefundReservationDeposit && (
                  <button
                    type="button"
                    className="ios-button-primary w-full sm:w-auto"
                    onClick={() => void handleReleaseReservation(reservationReleaseItem, true)}
                    disabled={isReleasingReservation}
                  >
                    Estornar sinal
                  </button>
                )}
              </div>
            }
          >
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-ios bg-amber-50 p-4 text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
                <AlertTriangle size={20} className="mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <p className="font-semibold">O que fazer com o sinal pago?</p>
                  <p className="text-sm leading-relaxed">
                    {!reservationReleaseItem.reservation?.depositAmount
                      ? 'Esta reserva não tem sinal registrado. Você ainda pode liberar o aparelho sem movimentar caixa.'
                      : canRefundReservationDeposit
                        ? `Sinal registrado: ${formatCurrencyBRL(reservationReleaseItem.reservation.depositAmount)}. Estornar cria uma saída no caixa; reter mantém o adiantamento recebido.`
                        : `Sinal registrado: ${formatCurrencyBRL(reservationReleaseItem.reservation.depositAmount)}. A liberação mantém o adiantamento recebido — o estorno exige permissão de estorno de sinal.`}
                  </p>
                </div>
              </div>
              <div className="rounded-ios border border-surface-light-300 p-3 text-sm app-text-secondary dark:border-surface-dark-300">
                <p className="font-semibold app-text-primary">{reservationReleaseItem.model}</p>
                <p>{reservationReleaseItem.reservation?.customerName || 'Cliente não informado'}</p>
              </div>
            </div>
          </Modal>
        )}
      </Suspense>

    </div>
  );
};

export default Inventory;
