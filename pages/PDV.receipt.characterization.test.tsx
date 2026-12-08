/**
 * Characterization tests — fixam o HTML dos comprovantes (80mm e A4) e o texto
 * da tela de sucesso do PDV como estão hoje, para a extração desses blocos em
 * componentes não mudar nada que o cliente recebe impresso ou pelo WhatsApp.
 *
 * A venda exibida é a que `addSale` devolve, então cada cenário monta uma venda
 * completa (com troca, desconto, cartão, devedor, pagamento ao cliente) sem
 * precisar percorrer todo o fluxo de tela para cada ramo.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Condition, DeviceType, StockStatus, WarrantyType } from '../types';
import type { Sale, StockItem } from '../types';
import PDV from './PDV';

vi.setConfig({ testTimeout: 60_000 });

const useDataMock = vi.fn();
const addSaleMock = vi.fn();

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
  ...overrides
});

const baseSale = (overrides: Partial<Sale>): Sale => ({
  id: 'sale-char-1',
  saleNumber: 42,
  customerId: 'cust-1',
  sellerId: 'sel-1',
  storeId: 'store-1',
  items: [stockItem({})],
  tradeInValue: 0,
  discount: 0,
  total: 3000,
  paymentMethods: [{ type: 'Pix', amount: 3000, account: 'Conta Bancária' }],
  date: '2026-03-10T15:30:00.000Z',
  warrantyExpiresAt: null,
  ...overrides
});

const SCENARIOS: Array<{ name: string; sale: Sale }> = [
  {
    name: 'trocas, desconto percentual, cartão com acréscimo, débito, devedor e garantias',
    sale: baseSale({
      items: [
        stockItem({ batteryHealth: 88, warrantyExpiresAt: '2026-06-08T12:00:00.000Z' }),
        stockItem({
          id: 'stk-2',
          model: 'iPhone 16 Novo',
          capacity: '',
          color: '',
          imei: '',
          condition: Condition.NEW,
          warrantyType: WarrantyType.APPLE,
          sellPrice: 6000
        })
      ],
      tradeIns: [
        { id: 'ti-1', stockItemId: 'sti-1', model: 'iPhone 11', capacity: '128 GB', color: 'Azul', imei: 'trade-1', condition: Condition.USED, receivedValue: 800 },
        { id: 'ti-2', stockItemId: 'sti-2', model: 'iPhone XR', receivedValue: 450.5 }
      ],
      tradeInValue: 1250.5,
      discount: 225,
      discountType: 'percent',
      discountPercent: 2.5,
      negotiatedSubtotal: 9000,
      total: 7524.5,
      paymentMethods: [
        { type: 'Pix', amount: 2000, account: 'Conta Bancária' },
        { type: 'Cartão', amount: 3000, customerAmount: 3150.75, installments: 10, cardBrand: 'outras', feeRate: 4.78, feeAmount: 150.75, account: 'Conta Bancária' },
        { type: 'Cartão Débito', amount: 1000, customerAmount: 1019.06, feeRate: 1.87, feeAmount: 19.06, account: 'Conta Bancária' },
        { type: 'Devedor', amount: 1524.5, debtInstallments: 3, debtDueDate: '2026-04-10' }
      ]
    })
  },
  {
    name: 'troca legada, desconto em reais e pagamento imediato ao cliente',
    sale: baseSale({
      items: [stockItem({ sellPrice: 1000 })],
      tradeIn: stockItem({ id: 'legacy-trade', model: 'iPhone 15 Pro', capacity: '512 GB', color: 'Natural', imei: 'legacy-imei', purchasePrice: 1600 }),
      tradeInValue: 1600,
      discount: 50,
      discountType: 'amount',
      discountPercent: null,
      total: 0,
      paymentMethods: [],
      clientPaymentAmount: 650,
      clientPaymentMode: 'immediate',
      clientPaymentMethod: 'Pix',
      clientPaymentAccount: 'Cofre'
    })
  },
  {
    name: 'pagamento ao cliente como dívida ativa, sem garantia e sem troca',
    sale: baseSale({
      saleNumber: undefined,
      items: [stockItem({ sellPrice: 1200 })],
      tradeInValue: 0,
      total: 0,
      paymentMethods: [],
      clientPaymentAmount: 300,
      clientPaymentMode: 'payable_debt',
      clientPaymentDueDate: '2026-05-20'
    })
  }
];

const dataContext = () => ({
  stock: [stockItem({})],
  customers: [
    {
      id: 'cust-1',
      name: 'Cliente Teste',
      cpf: '123.456.789-09',
      phone: '(85) 99999-0000',
      email: 'cliente@example.com',
      birthDate: '',
      purchases: 0,
      totalSpent: 0
    }
  ],
  sellers: [{ id: 'sel-1', name: 'Vendedor Teste', email: '', authUserId: '', storeId: '', totalSales: 0 }],
  stores: [{ id: 'store-1', name: 'Loja Centro', city: 'Fortaleza' }],
  addSale: addSaleMock,
  updateCustomer: vi.fn(),
  removeStockItem: vi.fn(),
  businessProfile: {
    name: 'Loja Teste',
    cnpj: '12.345.678/0001-90',
    address: 'Rua A, 100 - Centro',
    phone: '(85) 3333-0000',
    logoUrl: 'https://example.com/logo.png'
  },
  cardFeeSettings: {
    visaMasterRates: Array(18).fill(2.99),
    otherRates: Array(18).fill(3.99),
    debitRate: 1.87
  }
});

const finishSale = async (user: ReturnType<typeof userEvent.setup>) => {
  render(<PDV />);
  await user.click(screen.getByRole('combobox', { name: 'Vendedor' }));
  await user.click(await screen.findByText('Vendedor Teste'));
  await user.click(screen.getByRole('combobox', { name: 'Loja' }));
  await user.click(await screen.findByText('Loja Centro'));
  await user.click(screen.getByRole('combobox', { name: 'Cliente' }));
  await user.click(await screen.findByText('Cliente Teste'));
  await user.click(screen.getByRole('button', { name: /2\. Produtos/i }));
  await user.click(screen.getByRole('combobox', { name: 'Produto' }));
  await user.type(screen.getByPlaceholderText('Ex.: 13 256 azul, ou o IMEI/Serial'), 'iPhone');
  await user.click(screen.getByText(/iPhone 14 Test/));
  await user.click(screen.getByRole('button', { name: 'Adicionar ao carrinho' }));
  await user.click(screen.getByRole('button', { name: /Avançar para pagamento/i }));
  await user.click(screen.getByRole('button', { name: 'Pix' }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Adicionar' }));
  await user.click(screen.getByRole('button', { name: 'Finalizar Venda' }));
  await screen.findByText('Venda Realizada!');
};

describe('PDV receipts — characterization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    useDataMock.mockImplementation(dataContext);
  });

  it.each(SCENARIOS)('keeps the receipts and success text: $name', async ({ sale }) => {
    addSaleMock.mockResolvedValue(sale);
    const user = userEvent.setup();
    await finishSale(user);

    expect(document.getElementById('receipt-content-80mm')?.outerHTML).toMatchSnapshot('80mm');
    expect(document.getElementById('receipt-content-a4')?.outerHTML).toMatchSnapshot('a4');
    expect(document.querySelector('.screen-only')?.textContent).toMatchSnapshot('success-screen');
  });
});
