import { describe, expect, it, vi } from 'vitest';
import {
  Condition,
  DeviceType,
  StockStatus,
  WarrantyType,
  type PaymentMethod,
  type StockItem
} from '../../types';
import {
  applyDraftRestoreValues,
  DEPOSIT_REMOVED_WARNING,
  hasUserEditedBeforeDraftRestore,
  planDraftRestore,
  TRADE_IN_REMOVED_WARNING,
  type DraftRestoreSetters,
  type PdvEditState
} from './draftRestorePlan';
import type { PdvTradeInItem } from './reservationTradeIns';

const stockItem = (overrides: Partial<StockItem> = {}): StockItem => ({
  id: 'stock-1',
  type: DeviceType.IPHONE,
  model: 'iPhone 15',
  color: 'Preto',
  capacity: '128 GB',
  imei: 'imei-1',
  condition: Condition.NEW,
  status: StockStatus.AVAILABLE,
  storeId: 'store-1',
  purchasePrice: 2500,
  sellPrice: 3000,
  maxDiscount: 0,
  warrantyType: WarrantyType.STORE,
  costs: [],
  photos: [],
  entryDate: '2026-05-01',
  ...overrides
});

const pristine: PdvEditState = {
  step: 1,
  selectedStore: '',
  selectedSeller: '',
  selectedClient: '',
  hasSelectedProduct: false,
  cartCount: 0,
  paymentCount: 0,
  tradeInCount: 0,
  negotiatedPriceInput: ''
};

const orphanDeposit: PaymentMethod = {
  type: 'Pix',
  amount: 500,
  account: 'Conta Bancária',
  source: 'reservation_deposit',
  reservationId: 'res-gone',
  reservationDepositTransactionId: 'tx-gone'
};

const orphanReservationTradeIn = {
  id: 'trade-1',
  model: 'iPhone 11',
  reservationTradeIn: { reservationId: 'res-gone', pending: false }
} as unknown as PdvTradeInItem;

describe('hasUserEditedBeforeDraftRestore', () => {
  it('is false on an untouched first step', () => {
    expect(hasUserEditedBeforeDraftRestore(pristine)).toBe(false);
  });

  it.each<Partial<PdvEditState>>([
    { step: 2 },
    { selectedStore: 'store-1' },
    { selectedSeller: 'seller-1' },
    { selectedClient: 'client-1' },
    { hasSelectedProduct: true },
    { cartCount: 1 },
    { paymentCount: 1 },
    { tradeInCount: 1 },
    { negotiatedPriceInput: '0' }
  ])('is true once anything was edited: %o', (edit) => {
    expect(hasUserEditedBeforeDraftRestore({ ...pristine, ...edit })).toBe(true);
  });
});

describe('planDraftRestore', () => {
  it('waits for stock when the draft has devices', () => {
    expect(planDraftRestore({ cartItemIds: ['stock-1'] }, [])).toEqual({ status: 'wait' });
    expect(planDraftRestore({ selectedProductId: 'stock-1' }, [])).toEqual({ status: 'wait' });
  });

  it('restores the header only, skipping empty and invalid values, when there is no cart', () => {
    const plan = planDraftRestore(
      {
        selectedStore: 'store-1',
        selectedSeller: '',
        productConditionFilter: Condition.USED,
        storeWarrantyDays: 45 as 90,
        itemWarrantyDays: { 'stock-1': 180 },
        commission: 0,
        clientPaymentMode: 'payable_debt',
        negotiatedPriceInput: '3000,00'
      },
      []
    );
    expect(plan).toEqual({
      status: 'restore',
      values: {
        selectedStore: 'store-1',
        productConditionFilter: Condition.USED,
        itemWarrantyDays: { 'stock-1': 180 },
        commission: 0
      },
      warnings: []
    });
  });

  it('restores the cart, the negotiated price and the refund fields when every device is still in stock', () => {
    const item = stockItem();
    const plan = planDraftRestore(
      {
        cartItemIds: ['stock-1'],
        productConditionFilter: Condition.USED,
        originalSaleId: 'sale-1',
        originalSaleDate: '2026-06-01',
        draftTradeIns: [],
        clientPaymentMode: 'immediate',
        clientPaymentAccount: 'Cofre',
        clientPaymentMethod: 'Cartão',
        clientPaymentNotes: 'volta amanhã',
        discountConfig: { type: 'percent', value: 5 },
        negotiatedPriceInput: '3000.00'
      },
      [item, stockItem({ id: 'other' })]
    );
    expect(plan).toEqual({
      status: 'restore',
      values: {
        productConditionFilter: Condition.NEW,
        cartItems: [item],
        originalSaleId: 'sale-1',
        originalSaleDate: '2026-06-01',
        tradeInItems: [],
        clientPaymentMode: 'immediate',
        clientPaymentAccount: 'Cofre',
        clientPaymentMethod: 'Pix',
        clientPaymentNotes: 'volta amanhã',
        discountConfig: { type: 'percent', value: 5 },
        negotiatedPrice: 3000
      },
      draftLoaded: true,
      warnings: []
    });
  });

  it('drops the negotiated price when a device left the stock or the price is not positive', () => {
    const partial = planDraftRestore({ cartItemIds: ['stock-1', 'sold'], negotiatedPriceInput: '3000,00' }, [stockItem()]);
    expect(partial).toMatchObject({ status: 'restore', draftLoaded: false });
    expect(partial.status === 'restore' && partial.values.negotiatedPrice).toBeFalsy();

    const zero = planDraftRestore({ cartItemIds: ['stock-1'], negotiatedPriceInput: '0' }, [stockItem()]);
    expect(zero).toMatchObject({ status: 'restore', draftLoaded: false });
  });

  it('warns, in order, when the reservation deposit and the reservation trade-in are no longer valid', () => {
    const plan = planDraftRestore(
      {
        cartItemIds: ['stock-1'],
        payments: [orphanDeposit, { type: 'Pix', amount: 100, account: 'Conta Bancária' }],
        draftTradeIns: [orphanReservationTradeIn]
      },
      [stockItem()]
    );
    expect(plan).toMatchObject({
      status: 'restore',
      values: { payments: [{ type: 'Pix', amount: 100 }], tradeInItems: [] },
      warnings: [DEPOSIT_REMOVED_WARNING, TRADE_IN_REMOVED_WARNING]
    });
  });
});

describe('applyDraftRestoreValues', () => {
  it('calls only the setters of the restored fields', () => {
    const setters = {
      selectedStore: vi.fn(),
      commission: vi.fn(),
      cartItems: vi.fn()
    } as unknown as DraftRestoreSetters;
    applyDraftRestoreValues({ selectedStore: 'store-1', commission: 0 }, setters);
    expect(setters.selectedStore).toHaveBeenCalledWith('store-1');
    expect(setters.commission).toHaveBeenCalledWith(0);
    expect(setters.cartItems).not.toHaveBeenCalled();
  });
});
