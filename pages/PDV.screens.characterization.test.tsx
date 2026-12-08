/**
 * Characterization tests — fixam o texto que o operador vê em cada etapa do
 * PDV (cartões da etapa 1 e 2, resumo, lista de pagamentos, pagamento ao
 * cliente e os modais de pagamento/desconto) antes de fatiar `PDV.tsx` em
 * componentes. O cenário é montado por rascunho salvo, que é o caminho mais
 * curto para chegar a cada estado.
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Condition, DeviceType, StockStatus, WarrantyType } from '../types';
import type { StockItem } from '../types';
import PDV from './PDV';
import { writePdvDraft, type PdvDraft } from './pdv/pdvDraft';

vi.setConfig({ testTimeout: 60_000 });

const useDataMock = vi.fn();

vi.mock('../services/dataContext', () => ({
  useData: () => useDataMock()
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ role: 'admin' })
}));

vi.mock('../contexts/PermissionsContext', () => ({
  usePermissions: () => ({ can: () => true })
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    confirm: vi.fn(async () => true),
    dismiss: vi.fn(),
    clear: vi.fn()
  })
}));

vi.mock('../components/AddCustomerModal', () => ({ AddCustomerModal: () => null }));
vi.mock('../components/AddSellerModal', () => ({ AddSellerModal: () => null }));
vi.mock('../components/StockFormModal', () => ({ StockFormModal: () => null }));

const stockItem = (overrides: Partial<StockItem>): StockItem => ({
  id: 'stk-1',
  type: DeviceType.IPHONE,
  model: 'iPhone 14 Test',
  color: 'Preto',
  capacity: '256 GB',
  imei: 'imei-cart-001',
  condition: Condition.USED,
  status: StockStatus.AVAILABLE,
  storeId: 'store-1',
  purchasePrice: 2500,
  sellPrice: 3000,
  maxDiscount: 0,
  warrantyType: WarrantyType.STORE,
  costs: [],
  photos: [],
  entryDate: '2026-02-15',
  batteryHealth: 85,
  ...overrides
});

const tradeIn = (overrides: Partial<StockItem>): StockItem => stockItem({
  id: 'trade-1',
  model: 'iPhone 11 Troca',
  capacity: '128 GB',
  color: 'Azul',
  imei: 'trade-imei-1',
  status: StockStatus.PREPARATION,
  purchasePrice: 800,
  sellPrice: 0,
  batteryHealth: 81,
  ...overrides
});

const dataContext = () => ({
  stock: [
    stockItem({}),
    stockItem({ id: 'stk-2', model: 'iPhone 13 Test', imei: 'imei-cart-002', sellPrice: 2500, ram: '16GB', type: DeviceType.MACBOOK })
  ],
  customers: [{ id: 'cust-1', name: 'Cliente Teste', cpf: '123.456.789-09', phone: '', email: '', birthDate: '', purchases: 0, totalSpent: 0 }],
  sellers: [{ id: 'sel-1', name: 'Vendedor Teste', email: '', authUserId: '', storeId: '', totalSales: 0 }],
  stores: [{ id: 'store-1', name: 'Loja Centro', city: 'Fortaleza' }],
  addSale: vi.fn(),
  updateCustomer: vi.fn(),
  removeStockItem: vi.fn(),
  businessProfile: { name: 'Loja Teste' },
  cardFeeSettings: {
    visaMasterRates: [2.99, 4.09, 4.78, 5.47, 6.14, 6.81, 7.67, 8.33, 8.98, 9.63, 10.26, 10.9, 12.32, 12.94, 13.56, 14.17, 14.77, 15.37],
    otherRates: [3.99, 5.3, 5.99, 6.68, 7.35, 8.02, 9.47, 10.13, 10.78, 11.43, 12.06, 12.7, 13.32, 13.94, 14.56, 15.17, 15.77, 16.37],
    debitRate: 1.87
  }
});

const baseDraft: PdvDraft = {
  selectedStore: 'store-1',
  selectedSeller: 'sel-1',
  selectedClient: 'cust-1',
  productConditionFilter: Condition.USED
};

const text = (selector: string) => document.querySelector(selector)?.textContent;

const renderFromDraft = async (draft: PdvDraft) => {
  writePdvDraft(window.localStorage, { ...baseDraft, ...draft });
  render(<PDV />);
  await screen.findByText('Rascunho de venda ativo');
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Vendedor' })).toHaveTextContent('Vendedor Teste'));
};

describe('PDV screens — characterization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    useDataMock.mockImplementation(dataContext);
  });

  it('keeps step 1, step 2 and the payment list text with every payment type', async () => {
    const user = userEvent.setup();
    await renderFromDraft({
      cartItemIds: ['stk-1', 'stk-2'],
      commission: 75.5,
      itemWarrantyDays: { 'stk-1': 180, 'stk-2': 365 },
      draftTradeIns: [tradeIn({})],
      discountConfig: { type: 'percent', value: 5 },
      negotiatedPriceInput: '5600,00',
      originalSaleId: 'sale-old',
      originalSaleDate: '2026-03-01T15:00:00.000Z',
      payments: [
        { type: 'Pix', amount: 1000, account: 'Conta Bancária' },
        { type: 'Cartão', amount: 1000, customerAmount: 1050.25, installments: 3, cardBrand: 'outras', feeRate: 4.78, feeAmount: 50.25, account: 'Conta Bancária' },
        { type: 'Cartão Débito', amount: 500, customerAmount: 509.53, feeRate: 1.87, feeAmount: 9.53, account: 'Cofre' },
        { type: 'Devedor', amount: 400, debtInstallments: 2, debtDueDate: '2026-04-10', debtNotes: 'Paga dia 10' },
        { type: 'Dinheiro', amount: 150, account: 'Cofre' }
      ]
    });

    expect(text('.pdv-new-page')).toMatchSnapshot('step-1-page');

    await user.click(screen.getByRole('button', { name: /2\. Produtos/i }));
    expect(text('.pdv-new-main')).toMatchSnapshot('step-2-main');

    await user.click(screen.getByRole('button', { name: /3\. Pagamento/i }));
    expect(text('.pdv-new-main')).toMatchSnapshot('step-3-main');
    expect(text('.pdv-summary-card')).toMatchSnapshot('step-3-summary');
  });

  // Com o estoque já carregado ao abrir o PDV, o rascunho é restaurado no
  // primeiro commit, junto com o efeito do carrinho ainda vazio: o valor
  // negociado e o desconto salvos precisam sobreviver a esse efeito.
  it('restores the draft negotiated price and discount when stock is loaded at mount', async () => {
    await renderFromDraft({
      cartItemIds: ['stk-1'],
      negotiatedPriceInput: '3200,00',
      discountConfig: { type: 'percent', value: 5 }
    });

    expect(text('.pdv-summary-card')).toContain('Subtotal negociadoR$ 3.200,00');
    expect(text('.pdv-summary-card')).toContain('Desconto (');
  });

  it('restores the draft discount when the draft has no negotiated price', async () => {
    await renderFromDraft({
      cartItemIds: ['stk-1'],
      discountConfig: { type: 'percent', value: 5 }
    });

    expect(text('.pdv-summary-card')).toContain('Desconto (5.00%)');
  });

  it('keeps the client refund panel when the trade-in exceeds the sale', async () => {
    const user = userEvent.setup();
    await renderFromDraft({
      cartItemIds: ['stk-1'],
      draftTradeIns: [tradeIn({ purchasePrice: 3500 })],
      clientPaymentMode: 'immediate',
      clientPaymentAccount: 'Cofre',
      clientPaymentMethod: 'Dinheiro',
      clientPaymentNotes: 'Volta amanhã'
    });
    await user.click(screen.getByRole('button', { name: /3\. Pagamento/i }));
    expect(text('.pdv-summary-card')).toMatchSnapshot('refund-immediate');

    await user.click(screen.getByRole('button', { name: 'Dívida ativa' }));
    expect(text('.pdv-summary-card')).toMatchSnapshot('refund-payable-debt');
  });

  it('keeps the payment and discount modals text', async () => {
    const user = userEvent.setup();
    await renderFromDraft({ cartItemIds: ['stk-1'] });
    await user.click(screen.getByRole('button', { name: /3\. Pagamento/i }));

    const modalText = async (button: RegExp | string) => {
      await user.click(screen.getByRole('button', { name: button }));
      const dialog = screen.getByRole('dialog');
      const content = dialog.textContent;
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      return content;
    };

    expect(await modalText('Pix')).toMatchSnapshot('pix-modal');
    expect(await modalText('Dinheiro')).toMatchSnapshot('cash-modal');
    expect(await modalText('Cartão Crédito')).toMatchSnapshot('card-modal');
    expect(await modalText('Cartão Débito')).toMatchSnapshot('debit-modal');
    expect(await modalText('Devedor')).toMatchSnapshot('debt-modal');
    expect(await modalText(/Definir desconto/)).toMatchSnapshot('discount-modal');
  });
});
