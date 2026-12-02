import { Condition, StockStatus, type Seller, type StockItem, type StoreLocation } from '../../types';
import { calculateCardCharge } from '../../utils/cardFees';
import { formatCurrencyBRL } from '../../utils/inputMasks';
import { filterStockItemsByProductSearch } from '../../utils/productSearch';
import {
  formatReservationDayBR,
  isReservationDayExpired,
  resolveReservationSellerName
} from '../../utils/reservations';

export type InventoryConditionFilter = Condition | 'all';
export type ShareChannel = 'whatsapp' | 'instagram';
export type SharePaymentPlan = {
  installments: number;
  feeRate: number;
};

export type InventorySelectionInput = {
  stock: StockItem[];
  search: string;
  statuses: StockStatus[];
  condition: InventoryConditionFilter;
  storeId: string;
  stores: StoreLocation[];
  ignoreCondition?: boolean;
  /** Armazenamento em GB; null ou ausente = qualquer um. */
  capacityGb?: number | null;
  now: Date;
};

const modelCollator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

const formatShareCurrency = (value: number) => formatCurrencyBRL(value).replace(/\s/g, ' ');

export const parseCapacityToGb = (value?: string): number => {
  if (!value) return 0;

  const normalized = value.trim().toUpperCase();
  const match = normalized.match(/(\d+(?:[.,]\d+)?)(?:\s*)(TB|GB)?/);
  if (!match) return 0;

  const numericValue = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(numericValue)) return 0;

  const unit = match[2] || 'GB';
  if (unit === 'TB') return numericValue * 1024;
  return numericValue;
};

// Só armazenamento de verdade vira filtro: "45mm" (relógio) ou "8GB/256GB" não são uma capacidade.
const STORAGE_CAPACITY = /^\s*\d+(?:[.,]\d+)?\s*(?:GB|TB)?\s*$/i;

const storageGbOf = (item: StockItem): number =>
  STORAGE_CAPACITY.test(item.capacity || '') ? parseCapacityToGb(item.capacity) : 0;

export const formatCapacityGb = (gb: number): string => (gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${gb} GB`);

/** Capacidades que existem na lista, da menor para a maior; a escolhida fica mesmo sem aparelhos. */
export const listCapacityOptions = (items: StockItem[], selectedGb: number | null): number[] => {
  const capacities = new Set(items.map(storageGbOf));
  if (selectedGb !== null) capacities.add(selectedGb);
  capacities.delete(0);
  return [...capacities].sort((a, b) => a - b);
};

export const resolveBatterySortValue = (item: StockItem): number => {
  if (typeof item.batteryHealth === 'number' && Number.isFinite(item.batteryHealth)) {
    return item.batteryHealth;
  }
  return item.condition === Condition.NEW ? 100 : -1;
};

export const compareStockItemsForDisplay = (a: StockItem, b: StockItem): number => {
  const byModel = modelCollator.compare(a.model || '', b.model || '');
  if (byModel !== 0) return -byModel;

  const byCapacity = parseCapacityToGb(b.capacity) - parseCapacityToGb(a.capacity);
  if (byCapacity !== 0) return byCapacity;

  const byBattery = resolveBatterySortValue(b) - resolveBatterySortValue(a);
  if (byBattery !== 0) return byBattery;

  return (b.entryDate || '').localeCompare(a.entryDate || '');
};

const matchesStoreFilter = (item: StockItem, storeId: string, stores: StoreLocation[]): boolean => {
  if (storeId === 'all') return true;
  if (storeId.startsWith('city:')) {
    const cityFilter = storeId.replace('city:', '').toLowerCase();
    const storeCity = stores.find((store) => store.id === item.storeId)?.city?.toLowerCase() || '';
    return storeCity.includes(cityFilter);
  }
  return item.storeId === storeId;
};

type InventoryFacets = Pick<InventorySelectionInput, 'stock' | 'statuses' | 'condition' | 'storeId' | 'stores' | 'ignoreCondition'>;

/** Aparelhos dentro de situação, condição e loja, antes da busca e do armazenamento. */
export const selectInventoryFacetItems = ({
  stock,
  statuses,
  condition,
  storeId,
  stores,
  ignoreCondition = false
}: InventoryFacets): StockItem[] => stock.filter((item) => {
  const matchesStatus = statuses.includes(item.status);
  const matchesCondition = ignoreCondition || condition === 'all' ? true : item.condition === condition;
  const matchesStore = matchesStoreFilter(item, storeId, stores);

  return matchesStatus && matchesCondition && matchesStore;
});

export const selectInventoryRows = ({ search, capacityGb = null, ...facets }: InventorySelectionInput): StockItem[] => {
  const facetItems = selectInventoryFacetItems(facets);
  const filteredByFacets = capacityGb === null
    ? facetItems
    : facetItems.filter((item) => storageGbOf(item) === capacityGb);

  return filterStockItemsByProductSearch(
    filteredByFacets,
    search,
    (item) => item.model,
    (item) => [item.capacity, item.color, item.imei].filter(Boolean).join(' '),
    compareStockItemsForDisplay
  );
};

const normalizeInlineShareText = (value: string) => value.replace(/\s+/g, ' ').trim();

const truncateShareSegmentByLine = (value: string, maxLength: number): string => {
  if (value.length <= maxLength) return value;
  if (maxLength <= 3) return '.'.repeat(Math.max(0, maxLength));

  const lines = value.split('\n');
  const nextLines: string[] = [];

  for (const line of lines) {
    const candidate = [...nextLines, line].join('\n');
    if (candidate.length + 4 > maxLength) break;
    nextLines.push(line);
  }

  if (nextLines.length === 0) return `${value.slice(0, maxLength - 3).trimEnd()}...`;
  return `${nextLines.join('\n')}\n...`;
};

const formatStockShareItem = (
  item: StockItem,
  channel: ShareChannel,
  paymentPlan?: SharePaymentPlan
): string => {
  const battery = resolveBatterySortValue(item);
  const batteryLabel = battery >= 0 ? `${battery}%` : 'Bateria nao informada';
  const deviceLabel = normalizeInlineShareText(`${item.model} ${item.capacity || ''} ${item.color || ''}`);
  const cardCharge = paymentPlan
    ? calculateCardCharge(item.sellPrice, paymentPlan.feeRate, paymentPlan.installments)
    : null;

  if (channel === 'whatsapp') {
    return [
      `• ${deviceLabel}`,
      `  🔋 ${batteryLabel} | 💰 À vista ${formatShareCurrency(item.sellPrice)}`,
      cardCharge ? `  💳 ${cardCharge.installments}x de ${formatShareCurrency(cardCharge.installmentAmount)}` : null
    ].filter(Boolean).join('\n');
  }

  return [
    `${deviceLabel} 🔋 ${batteryLabel}`,
    `À vista ${formatShareCurrency(item.sellPrice)}${cardCharge ? ` | ${cardCharge.installments}x de ${formatShareCurrency(cardCharge.installmentAmount)}` : ''}`
  ].join('\n');
};

export const buildStockShareText = (
  items: StockItem[],
  channel: ShareChannel,
  paymentPlan?: SharePaymentPlan
): string => {
  const sortedItems = [...items].sort(compareStockItemsForDisplay);
  const groups = [
    { condition: Condition.NEW, label: channel === 'whatsapp' ? '🆕 *NOVOS*' : 'Novos' },
    { condition: Condition.USED, label: channel === 'whatsapp' ? '♻️ *SEMINOVOS*' : 'Seminovos' }
  ];

  // Grupo vazio ("Seminovos: nenhum") só polui a mensagem que o cliente lê.
  const groupTexts = groups
    .map(({ condition, label }) => ({
      label,
      items: sortedItems.filter((item) => item.condition === condition)
    }))
    .filter((group) => group.items.length > 0)
    .map(({ label, items: groupItems }) => ({
      label,
      text: groupItems.map((item) => formatStockShareItem(item, channel, paymentPlan)).join('\n')
    }));

  if (channel === 'instagram') {
    const header = 'Lista de estoque\n';
    const fixedLength = header.length + groupTexts.reduce((sum, group) => sum + `${group.label}:\n`.length, 0) + '\n'.length;
    const segmentBudget = Math.max(0, Math.floor((1000 - fixedLength) / Math.max(1, groupTexts.length)));
    return (
      `${header}${groupTexts
        .map((group) => `${group.label}:\n${truncateShareSegmentByLine(group.text, segmentBudget)}`)
        .join('\n')}`
    );
  }

  return `*📱 LISTA DE ESTOQUE*\n\n${groupTexts.map((group) => `${group.label}\n${group.text}`).join('\n\n')}`;
};

export const isReservationExpired = (item: StockItem, now: Date): boolean => {
  if (item.status !== StockStatus.RESERVED) return false;
  return isReservationDayExpired(item.reservation?.expiresAt, now);
};

export const getReservationSummary = (item: StockItem, sellers: Seller[]): string => {
  if (!item.reservation) return 'Reserva sem dados vinculados';
  const expiresAt = formatReservationDayBR(item.reservation.expiresAt) || 'sem validade';

  const sellerName = resolveReservationSellerName(item.reservation, sellers);
  const sellerPart = sellerName ? ` · Vendedor: ${sellerName}` : '';
  return `${item.reservation.customerName} · ${expiresAt}${sellerPart}`;
};

export type ShareScope = 'filtered' | 'available' | 'selected';
export type SharePriceMode = 'cash' | 'installments';
export const INSTAGRAM_SHARE_CHAR_LIMIT = 1000;

export type DefaultShareScopeInput = {
  selectedCount: number;
  filteredCount: number;
  hasActiveFilters: boolean;
};

// Sugere o recorte que a pessoa mais provavelmente quer: o que ela acabou de
// escolher, senão o que está filtrando na tela, senão o estoque disponível inteiro.
export const resolveDefaultShareScope = ({
  selectedCount,
  filteredCount,
  hasActiveFilters
}: DefaultShareScopeInput): ShareScope => {
  if (selectedCount > 0) return 'selected';
  if (hasActiveFilters && filteredCount > 0) return 'filtered';
  return 'available';
};

export const countShareItemsByCondition = (items: StockItem[]) => ({
  newCount: items.filter((item) => item.condition === Condition.NEW).length,
  usedCount: items.filter((item) => item.condition === Condition.USED).length
});
