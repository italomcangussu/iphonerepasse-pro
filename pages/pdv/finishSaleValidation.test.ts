import { describe, expect, it } from 'vitest';
import {
  Condition,
  DeviceType,
  StockStatus,
  WarrantyType,
  type PaymentMethod,
  type StockItem,
  type StockReservation
} from '../../types';
import { finishSaleSuccessMessage, validateFinishSale, type FinishSaleState } from './finishSaleValidation';
import type { PdvTradeInItem } from './reservationTradeIns';

const reservation = (overrides: Partial<StockReservation> = {}): StockReservation => ({
  id: 'res-1',
  stockItemId: 'stock-1',
  customerName: 'Cliente',
  customerPhone: '85999999999',
  reservedAt: '2026-07-01T12:00:00Z',
  depositAmount: 500,
  depositPaymentMethod: 'Pix',
  depositTransactionId: 'tx-deposit-1',
  status: 'active',
  createdAt: '2026-07-01T12:00:00Z',
  updatedAt: '2026-07-01T12:00:00Z',
  ...overrides
});

const item = (overrides: Partial<StockItem> = {}): StockItem => ({
  id: 'stock-1',
  type: DeviceType.IPHONE,
  model: 'iPhone 15',
  color: 'Preto',
  capacity: '128 GB',
  imei: 'imei-1',
  condition: Condition.USED,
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

const depositPayment: PaymentMethod = {
  type: 'Pix',
  amount: 500,
  account: 'Conta Bancária',
  source: 'reservation_deposit',
  reservationId: 'res-1',
  reservationDepositTransactionId: 'tx-deposit-1'
};

const ready: FinishSaleState = {
  step: 3,
  selectedSeller: 'seller-1',
  selectedStore: 'store-1',
  selectedClient: 'client-1',
  cartItems: [item()],
  liveCartItems: [item()],
  payments: [{ type: 'Pix', amount: 3000, account: 'Conta Bancária' }],
  tradeInItems: [],
  negotiatedSubtotal: 3000,
  clientOwedAmount: 0,
  clientPaymentMode: 'immediate',
  clientPaymentAccount: 'Conta Bancária',
  hasPaymentPending: false,
  hasPaymentOverage: false
};

describe('validateFinishSale', () => {
  it('lets a complete, balanced sale through', () => {
    expect(validateFinishSale(ready)).toBeNull();
  });

  it('checks step, seller, store, client and cart in this order', () => {
    const blank = { ...ready, step: 2, selectedSeller: '', selectedStore: '', selectedClient: '', cartItems: [] };
    expect(validateFinishSale(blank)?.toast).toBe('Conclua as etapas antes de finalizar a venda.');
    expect(validateFinishSale({ ...blank, step: 3 })).toEqual({ fieldErrors: { seller: 'Selecione um vendedor.' }, toast: 'Selecione um vendedor.' });
    expect(validateFinishSale({ ...blank, step: 3, selectedSeller: 'v' })?.toast).toBe('Selecione uma loja.');
    expect(validateFinishSale({ ...blank, step: 3, selectedSeller: 'v', selectedStore: 's' })?.toast).toBe('Selecione um cliente.');
    expect(validateFinishSale({ ...ready, cartItems: [] })).toEqual({
      fieldErrors: { product: 'Selecione um produto.' },
      toast: 'Selecione ao menos um produto.'
    });
  });

  it('requires the reservation deposit as a payment while the reservation is active', () => {
    const reserved = item({ reservation: reservation() });
    expect(validateFinishSale({ ...ready, liveCartItems: [reserved] })?.toast)
      .toBe('Inclua o sinal já pago da reserva antes de finalizar a venda.');
    expect(validateFinishSale({ ...ready, liveCartItems: [reserved], payments: [depositPayment, ...ready.payments] })).toBeNull();
  });

  it('removes a deposit whose reservation was released', () => {
    const issue = validateFinishSale({ ...ready, payments: [depositPayment, ...ready.payments] });
    expect(issue).toEqual({
      fieldErrors: { payment: 'O sinal da reserva não é mais válido.' },
      toast: 'O sinal desta reserva foi estornado ou retido. Ele foi removido — refaça o pagamento.',
      correction: { kind: 'removePayments', payments: [depositPayment] }
    });
  });

  it('drops trade-ins of a cancelled reservation, then sends incomplete ones back to the cart', () => {
    const cancelled = { id: 't1', model: 'iPhone 11', reservationTradeIn: { reservationId: 'res-x', pending: false } } as unknown as PdvTradeInItem;
    const kept = { id: 't2', model: 'iPhone 12' } as unknown as PdvTradeInItem;
    expect(validateFinishSale({ ...ready, tradeInItems: [cancelled, kept] })?.correction)
      .toEqual({ kind: 'replaceTradeIns', tradeIns: [kept] });

    const pending = { id: 't3', model: 'iPhone 13', reservationTradeIn: { reservationId: 'res-1', pending: true } } as unknown as PdvTradeInItem;
    const liveReserved = item({ reservation: reservation({ depositAmount: 0 }) });
    expect(validateFinishSale({ ...ready, liveCartItems: [liveReserved], tradeInItems: [pending] })).toEqual({
      toast: 'Complete os dados da troca iPhone 13 antes de finalizar a venda.',
      correction: { kind: 'backToCart' }
    });
  });

  it('blocks on price, refund account and payment balance without a toast where the screen already shows it', () => {
    expect(validateFinishSale({ ...ready, negotiatedSubtotal: 0 })).toEqual({ fieldErrors: { pricing: 'Informe um valor negociado maior que zero.' } });
    expect(validateFinishSale({ ...ready, clientOwedAmount: 50, clientPaymentAccount: '' })).toEqual({
      toast: 'Selecione a conta/cofre de origem do pagamento ao cliente.'
    });
    expect(validateFinishSale({ ...ready, clientOwedAmount: 50, clientPaymentAccount: '', clientPaymentMode: 'payable_debt' })).toBeNull();
    expect(validateFinishSale({ ...ready, hasPaymentPending: true })).toEqual({ fieldErrors: { payment: 'Existe pagamento pendente.' } });
    expect(validateFinishSale({ ...ready, hasPaymentOverage: true })).toEqual({
      fieldErrors: { payment: 'Pagamento excede o total da venda. Ajuste ou remova pagamentos.' }
    });
  });
});

describe('finishSaleSuccessMessage', () => {
  it('describes how the store settled with the client', () => {
    expect(finishSaleSuccessMessage(0, 'immediate', 'Pix')).toBe('Venda registrada.');
    expect(finishSaleSuccessMessage(150, 'immediate', 'Pix')).toBe('Venda finalizada — R$ 150,00 pago ao cliente via Pix.');
    expect(finishSaleSuccessMessage(150, 'payable_debt', 'Pix')).toBe('Venda finalizada — R$ 150,00 adicionado às dívidas ativas.');
  });
});
