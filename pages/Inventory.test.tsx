import { MemoryRouter } from 'react-router-dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Condition, DeviceType, StockStatus, WarrantyType } from '../types';
import Inventory, { buildStockShareText } from './Inventory';

const useDataMock = vi.fn();
const usePermissionsMock = vi.fn();
const useAuthMock = vi.fn();
const sendReservationWhatsAppMock = vi.fn();
const toastMock = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  confirm: vi.fn(),
  dismiss: vi.fn(),
  clear: vi.fn()
};

const mockMatchMediaWidth = (width: number) => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('hover: hover') || query.includes('pointer: fine')
        ? width >= 1024
        : /max-width:\s*(\d+)px/.test(query)
          ? width <= Number(query.match(/max-width:\s*(\d+)px/)?.[1])
          : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
};

vi.mock('../services/dataContext', () => ({
  useData: () => useDataMock()
}));

vi.mock('../contexts/PermissionsContext', () => ({
  usePermissions: () => usePermissionsMock()
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => useAuthMock()
}));

vi.mock('../utils/sendReservationWhatsApp', () => ({
  sendReservationWhatsApp: (...args: unknown[]) => sendReservationWhatsAppMock(...args)
}));

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => toastMock
}));

vi.mock('../components/StockFormModal', () => ({
  StockFormModal: ({ onDelete, onAddToInUse }: { onDelete?: () => void; onAddToInUse?: () => void }) => (
    <div>
      {onDelete && (
        <button type="button" onClick={onDelete}>
          Confirmar exclusao mock
        </button>
      )}
      {onAddToInUse && (
        <button type="button" onClick={onAddToInUse}>
          Adicionar em Uso
        </button>
      )}
    </div>
  )
}));

vi.mock('../components/StockReservationModal', () => ({
  StockReservationModal: ({
    open,
    initialTradeIn,
    onSave,
    onRequestCreateCustomer,
  }: {
    open: boolean;
    initialTradeIn?: { description: string; value: number } | null;
    onSave: (input: any, message: any) => Promise<void> | void;
    onRequestCreateCustomer?: () => void;
  }) => {
    if (!open) return null;
    const input = {
      customerName: 'Cliente Reserva',
      customerPhone: '88999990000',
      expiresAt: '2026-06-20',
      depositAmount: 100,
      depositPaymentMethod: 'Pix',
      notes: 'Sinal confirmado'
    };
    const message = { content: 'Olá Cliente Reserva! Sua reserva foi concluída.', template: '{{cliente}}' };
    return (
      <div role="dialog" aria-label="Reservar aparelho">
        <p>{initialTradeIn ? `Troca ${initialTradeIn.description} = ${initialTradeIn.value}` : 'Sem troca'}</p>
        <button type="button" onClick={onRequestCreateCustomer}>
          Cadastrar cliente da reserva
        </button>
        <button type="button" onClick={() => onSave(input, { ...message, send: true })}>
          Salvar reserva mock
        </button>
        <button type="button" onClick={() => onSave(input, { ...message, send: false })}>
          Salvar reserva sem mensagem mock
        </button>
      </div>
    );
  }
}));

vi.mock('../components/StockDetailsModal', () => ({
  StockDetailsModal: ({
    open,
    onEditReservation,
    onSellReserved,
    onReleaseReservation,
    onReserveWithSimulation,
    item,
  }: {
    open?: boolean;
    item?: unknown;
    onReserveWithSimulation?: (item: any, tradeIns: Array<{ label: string; receivedValue: number }>) => void;
    onEditReservation?: () => void;
    onSellReserved?: () => void;
    onReleaseReservation?: () => void;
  }) => open ? (
    <div role="dialog" aria-label="Detalhes do aparelho">
      {onEditReservation && (
        <button type="button" onClick={onEditReservation}>
          Editar reserva
        </button>
      )}
      {onSellReserved && (
        <button type="button" onClick={onSellReserved}>
          Vender reservado
        </button>
      )}
      {onReserveWithSimulation && (
        <button
          type="button"
          onClick={() => onReserveWithSimulation(item, [{ label: 'iPhone 11 64GB', receivedValue: 2400 }])}
        >
          Reservar com esta simulação
        </button>
      )}
      {onReleaseReservation && (
        <button type="button" onClick={onReleaseReservation}>
          Liberar reserva
        </button>
      )}
    </div>
  ) : null
}));

describe('Inventory table columns', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMatchMediaWidth(1280);
    localStorage.clear();
    window.location.hash = '';
    vi.spyOn(window, 'open').mockImplementation(() => null);
    toastMock.confirm.mockResolvedValue(true);
    usePermissionsMock.mockReturnValue({
      can: vi.fn(() => true)
    });
    useAuthMock.mockReturnValue({ role: 'admin', profile: { id: 'user-1', role: 'admin', sellerId: null } });
    sendReservationWhatsAppMock.mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      stock: [
        {
          id: 'stk-new',
          type: DeviceType.IPHONE,
          model: 'iPhone 16',
          color: 'Branco',
          hasBox: true,
          capacity: '256 GB',
          imei: '111111111111111',
          condition: Condition.NEW,
          status: StockStatus.AVAILABLE,
          batteryHealth: 100,
          storeId: 'store-1',
          purchasePrice: 5500,
          sellPrice: 6700,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        },
        {
          id: 'stk-used',
          type: DeviceType.IPHONE,
          model: 'iPhone 14',
          color: 'Preto',
          hasBox: false,
          capacity: '128 GB',
          imei: '222222222222222',
          condition: Condition.USED,
          status: StockStatus.AVAILABLE,
          batteryHealth: 85,
          storeId: 'store-2',
          purchasePrice: 2800,
          sellPrice: 3500,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        },
        {
          id: 'stk-sold',
          type: DeviceType.IPHONE,
          model: 'iPhone 15 Pro (Vendido)',
          color: 'Titânio',
          hasBox: true,
          capacity: '128 GB',
          imei: '999999999999999',
          condition: Condition.USED,
          status: StockStatus.SOLD,
          batteryHealth: 90,
          storeId: 'store-1',
          purchasePrice: 4200,
          sellPrice: 5200,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        },
        {
          id: 'stk-reserved',
          type: DeviceType.IPHONE,
          model: 'iPhone 15 Reservado',
          color: 'Preto',
          hasBox: true,
          capacity: '256 GB',
          imei: '555555555555555',
          condition: Condition.USED,
          status: StockStatus.RESERVED,
          batteryHealth: 91,
          storeId: 'store-1',
          purchasePrice: 3900,
          sellPrice: 4800,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01',
          reservation: {
            id: 'res-1',
            stockItemId: 'stk-reserved',
            customerName: 'Cliente Antigo',
            customerPhone: '88988887777',
            reservedAt: '2026-06-01T12:00:00.000Z',
            expiresAt: '2026-06-02T00:00:00.000Z',
            depositAmount: 250,
            depositPaymentMethod: 'Pix',
            depositTransactionId: 'trx-res-1',
            notes: null,
            status: 'active',
            releasedAt: null,
            soldAt: null,
            createdAt: '2026-06-01T12:00:00.000Z',
            updatedAt: '2026-06-01T12:00:00.000Z'
          }
        },
        {
          id: 'stk-prep-sobral',
          type: DeviceType.IPHONE,
          model: 'iPhone 13',
          color: 'Azul',
          hasBox: false,
          capacity: '128 GB',
          imei: '333333333333333',
          condition: Condition.USED,
          status: StockStatus.PREPARATION,
          batteryHealth: 82,
          storeId: 'store-2',
          purchasePrice: 2400,
          sellPrice: 3100,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        },
        {
          id: 'stk-prep-fortaleza',
          type: DeviceType.IPHONE,
          model: 'iPhone 12',
          color: 'Roxo',
          hasBox: true,
          capacity: '64 GB',
          imei: '444444444444444',
          condition: Condition.USED,
          status: StockStatus.PREPARATION,
          batteryHealth: 88,
          storeId: 'store-1',
          purchasePrice: 1800,
          sellPrice: 2400,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        }
      ],
      removeStockItem: vi.fn(),
      updateStockItem: vi.fn(),
      reserveStockItem: vi.fn(),
      updateStockReservation: vi.fn(),
      reservationMessageSettings: { template: 'Olá {{cliente}}!', sendByDefault: true },
      updateReservationMessageSettings: vi.fn().mockResolvedValue(undefined),
      releaseStockReservation: vi.fn(),
      addCustomer: vi.fn(),
      findOrCreateCustomer: vi.fn().mockResolvedValue({
        id: 'cust-res-1',
        name: 'CLIENTE ANTIGO',
        cpf: '',
        phone: '88988887777',
        email: '',
        purchases: 0,
        totalSpent: 0
      }),
      customers: [
        {
          id: 'cust-1',
          name: 'Cliente Cadastrado',
          cpf: '123.456.789-00',
          phone: '(85) 99999-0000',
          email: '',
          purchases: 0,
          totalSpent: 0
        }
      ],
      stores: [
        { id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' },
        { id: 'store-2', name: 'Matriz Sobral', city: 'Sobral' }
      ]
    });
  });

  it('renders current stock table headers and battery badges', () => {
    const { container } = render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(screen.getByRole('button', { name: 'Geral' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Loja' })).not.toBeInTheDocument();

    const table = container.querySelector('table');
    expect(table).toBeInTheDocument();
    expect(within(table as HTMLElement).getByText('Dispositivo')).toBeInTheDocument();
    expect(within(table as HTMLElement).getByText('Caixa')).toBeInTheDocument();
    expect(within(table as HTMLElement).queryByText('Custo Total')).not.toBeInTheDocument();
    expect(within(table as HTMLElement).queryByText('Lucro')).not.toBeInTheDocument();

    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('85%')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 15 Pro (Vendido)')).not.toBeInTheDocument();
  });

  it('keeps the compact card layout through iPad portrait widths', async () => {
    mockMatchMediaWidth(834);
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(await screen.findByTestId('inventory-content')).toBeInTheDocument();
    expect(screen.queryByText('Tabela do Estoque')).not.toBeInTheDocument();
  });

  it('exposes the inventory search with an accessible name', async () => {
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(await screen.findByRole('searchbox', { name: /buscar no estoque/i })).toBeInTheDocument();
  });

  it('separates reserved stock from available tab', async () => {
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(screen.getByText('iPhone 16')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 15 Reservado')).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });

    expect(screen.getByText('iPhone 15 Reservado')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 16')).not.toBeInTheDocument();
    expect(screen.getByText('Reserva vencida')).toBeInTheDocument();
    expect(screen.getByText('Sinal R$ 250,00')).toBeInTheDocument();
    // O prazo aparece como termo relativo, não como a data crua que o operador
    // teria que comparar de cabeça com o dia de hoje.
    expect(screen.getByText(/^Vencida (ontem|há \d+ dias)$/)).toBeInTheDocument();
    expect(screen.queryByText('01/06/2026')).toBeNull();
  });

  it('shows when a reserved device has no deposit', async () => {
    const baseData = useDataMock();
    useDataMock.mockReturnValue({
      ...baseData,
      stock: baseData.stock.map((item: any) => (
        item.id === 'stk-reserved'
          ? { ...item, reservation: { ...item.reservation, depositAmount: 0 } }
          : item
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });

    expect(screen.getByText('Sem sinal')).toBeInTheDocument();
    expect(screen.queryByText(/Sinal R\$ 0,00/)).not.toBeInTheDocument();
  });

  it('reserves an available stock item with structured data', async () => {
    const reserveStockItem = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      reserveStockItem
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar iPhone 16/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar reserva mock' }));
    });

    expect(reserveStockItem).toHaveBeenCalledWith('stk-new', {
      customerName: 'Cliente Reserva',
      customerPhone: '88999990000',
      expiresAt: '2026-06-20',
      depositAmount: 100,
      depositPaymentMethod: 'Pix',
      notes: 'Sinal confirmado'
    });
    await waitFor(() => {
      expect(toastMock.success).toHaveBeenCalledWith('Aparelho reservado.');
    });
  });

  it('sends the reservation confirmation message through the CRM after saving', async () => {
    const reserveStockItem = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      reserveStockItem
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar iPhone 16/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar reserva mock' }));
    });

    await waitFor(() => {
      expect(sendReservationWhatsAppMock).toHaveBeenCalledWith(expect.objectContaining({
        phone: '88999990000',
        storeId: 'store-1',
        content: 'Olá Cliente Reserva! Sua reserva foi concluída.',
        customerName: 'Cliente Reserva',
        stockItemId: 'stk-new'
      }));
    });
  });

  it('skips the confirmation message when the reservation opts out', async () => {
    const reserveStockItem = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      reserveStockItem
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar iPhone 16/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar reserva sem mensagem mock' }));
    });

    await waitFor(() => {
      expect(toastMock.success).toHaveBeenCalledWith('Aparelho reservado.');
    });
    expect(sendReservationWhatsAppMock).not.toHaveBeenCalled();
  });

  it('keeps the reservation saved when the confirmation message fails', async () => {
    const reserveStockItem = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      reserveStockItem
    });
    sendReservationWhatsAppMock.mockRejectedValue(new Error('Nenhum canal WhatsApp ativo configurado para esta loja.'));

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reservar iPhone 16/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar reserva mock' }));
    });

    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith(
        expect.stringContaining('Nenhum canal WhatsApp ativo configurado para esta loja.'),
        expect.objectContaining({ title: 'Reserva salva, mensagem não enviada' })
      );
    });
    expect(toastMock.success).toHaveBeenCalledWith('Aparelho reservado.');
    expect(reserveStockItem).toHaveBeenCalled();
  });

  it('opens the new customer modal above the stock reservation modal', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: /Reservar iPhone 16/i }));
    await user.click(screen.getByRole('button', { name: 'Cadastrar cliente da reserva' }));

    expect(screen.getByRole('dialog', { name: 'Reservar aparelho' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Novo Cliente' })).toBeInTheDocument();
  });

  it('asks whether to refund the reservation deposit before releasing a reserved stock item', async () => {
    const releaseStockReservation = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      releaseStockReservation
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Liberar reserva' }));
    });
    expect(screen.getByRole('dialog', { name: 'Cancelar reserva' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Estornar sinal' }));
    });

    expect(releaseStockReservation).toHaveBeenCalledWith('stk-reserved', { refundDeposit: true });
  });

  it('can release a reservation while retaining the paid deposit', async () => {
    const releaseStockReservation = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      releaseStockReservation
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Liberar reserva' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reter sinal' }));
    });

    expect(releaseStockReservation).toHaveBeenCalledWith('stk-reserved', { refundDeposit: false });
  });

  it('lets a seller reserve and release without inventory edit permission', async () => {
    // Producao: vendedor tem inventory.is_editable = false, mas reservar e uma
    // acao de venda e vive na chave inventory_reserve.
    usePermissionsMock.mockReturnValue({
      can: vi.fn((key: string, action = 'visible') => (
        action === 'visible' ? true : key === 'inventory_reserve'
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(screen.getByRole('button', { name: /Reservar iPhone 16/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar iPhone 16/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    expect(screen.getByRole('button', { name: /Vender iPhone 15 Reservado reservado/i })).toBeInTheDocument();
  });

  it('hides reservation actions when only the inventory edit permission is granted', async () => {
    usePermissionsMock.mockReturnValue({
      can: vi.fn((key: string, action = 'visible') => (
        action === 'visible' ? true : key === 'inventory'
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(screen.getByRole('button', { name: /Editar iPhone 16/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Reservar iPhone 16/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    expect(screen.queryByRole('button', { name: /Vender iPhone 15 Reservado reservado/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Liberar iPhone 15 Reservado/i })).not.toBeInTheDocument();
  });

  it('hides "Vender reservado" without the reservation permission', async () => {
    usePermissionsMock.mockReturnValue({
      can: vi.fn((key: string, action = 'visible') => (
        action === 'visible' ? true : key !== 'inventory_reserve'
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });

    expect(screen.getByRole('dialog', { name: 'Detalhes do aparelho' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vender reservado' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar reserva' })).not.toBeInTheDocument();
  });

  it('hides "Vender reservado" when the user cannot open the PDV', async () => {
    usePermissionsMock.mockReturnValue({
      can: vi.fn((key: string, action = 'visible') => (
        action === 'visible' ? key !== 'pdv' : true
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });

    expect(screen.queryByRole('button', { name: 'Vender reservado' })).not.toBeInTheDocument();
    // Editar reserva continua disponivel: nao depende do PDV.
    expect(screen.getByRole('button', { name: 'Editar reserva' })).toBeInTheDocument();
  });

  it('hides the deposit refund option without the refund or finance edit permission', async () => {
    const releaseStockReservation = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      releaseStockReservation
    });
    // Producao: vendedor libera a reserva, mas nao devolve o sinal.
    usePermissionsMock.mockReturnValue({
      can: vi.fn((key: string, action = 'visible') => (
        action === 'visible' ? true : key !== 'finance' && key !== 'inventory_reserve_refund'
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Liberar reserva' }));
    });

    expect(screen.getByRole('dialog', { name: 'Cancelar reserva' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Estornar sinal' })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reter sinal' }));
    });

    expect(releaseStockReservation).toHaveBeenCalledWith('stk-reserved', { refundDeposit: false });
  });

  it('lets a manager refund the reservation deposit without the finance permission', async () => {
    // Producao: gerente nao tem Financeiro, mas resolve a desistencia da
    // reserva no balcao pela chave dedicada inventory_reserve_refund.
    const releaseStockReservation = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      releaseStockReservation
    });
    usePermissionsMock.mockReturnValue({
      can: vi.fn((key: string, action = 'visible') => (
        action === 'visible' ? key !== 'finance' : key === 'inventory_reserve' || key === 'inventory_reserve_refund'
      ))
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Liberar reserva' }));
    });

    expect(screen.getByRole('dialog', { name: 'Cancelar reserva' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Estornar sinal' }));
    });

    expect(releaseStockReservation).toHaveBeenCalledWith('stk-reserved', { refundDeposit: true });
  });

  it('discards the PDV draft of the reserved item when the reservation is released with a refund', async () => {
    const releaseStockReservation = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      releaseStockReservation
    });
    // Rascunho gravado pelo "Vender reservado": carrega o sinal já pago, que
    // deixa de existir quando a reserva é cancelada com estorno.
    localStorage.setItem('pdv:draft:v1', JSON.stringify({
      version: 1,
      draft: {
        selectedStore: 'store-1',
        cartItemIds: ['stk-reserved'],
        payments: [{
          type: 'Pix',
          amount: 250,
          account: 'Conta Bancária',
          source: 'reservation_deposit',
          reservationId: 'res-1',
          reservationDepositTransactionId: 'trx-res-1'
        }]
      }
    }));

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Liberar reserva' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Estornar sinal' }));
    });

    expect(releaseStockReservation).toHaveBeenCalledWith('stk-reserved', { refundDeposit: true });
    expect(localStorage.getItem('pdv:draft:v1')).toBeNull();
    expect(toastMock.info).toHaveBeenCalledWith('O rascunho de venda deste aparelho foi descartado.');
  });

  it('starts a PDV draft from a reserved device with the reservation customer and paid deposit attached', async () => {
    const findOrCreateCustomer = vi.fn().mockResolvedValue({
      id: 'cust-res-1',
      name: 'CLIENTE ANTIGO',
      cpf: '',
      phone: '88988887777',
      email: '',
      purchases: 0,
      totalSpent: 0
    });
    useDataMock.mockReturnValue({
      ...useDataMock(),
      findOrCreateCustomer
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Vender reservado' }));
    });

    const storedDraft = JSON.parse(localStorage.getItem('pdv:draft:v1') || '{}');

    expect(findOrCreateCustomer).toHaveBeenCalledWith({
      name: 'Cliente Antigo',
      phone: '88988887777'
    });
    expect(window.location.hash).toBe('#/pdv/nova-venda');
    expect(toastMock.info).not.toHaveBeenCalled();
    expect(storedDraft.draft).toMatchObject({
      selectedStore: 'store-1',
      selectedClient: 'cust-res-1',
      cartItemIds: ['stk-reserved'],
      productConditionFilter: Condition.USED,
      payments: [
        {
          type: 'Pix',
          amount: 250,
          account: 'Conta Bancária',
          source: 'reservation_deposit',
          reservationId: 'res-1',
          reservationDepositTransactionId: 'trx-res-1'
        }
      ]
    });
  });

  it('leva as trocas da reserva para o rascunho do PDV', async () => {
    const baseData = useDataMock();
    const tradeIn = {
      description: 'resumo',
      value: 2400,
      items: [{ model: 'iPhone 11', capacity: '64GB', value: 1400 }, { model: 'iPhone XR', value: 1000 }]
    };
    useDataMock.mockReturnValue({
      ...baseData,
      stock: baseData.stock.map((item: any) =>
        item.id === 'stk-reserved' ? { ...item, reservation: { ...item.reservation, tradeIn } } : item
      )
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);
    for (const name of ['Reservado', /Ver detalhes de iPhone 15 Reservado/i, 'Vender reservado']) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name }));
      });
    }

    const { draft } = JSON.parse(localStorage.getItem('pdv:draft:v1') || '{}');
    expect(draft.draftTradeIns).toMatchObject([
      { model: 'iPhone 11', capacity: '64 GB', purchasePrice: 1400, reservationTradeIn: { pending: true } },
      { model: 'iPhone XR', purchasePrice: 1000, reservationTradeIn: { pending: true } }
    ]);
  });

  it('still opens the PDV draft without a client when the reservation customer cannot be linked', async () => {
    const findOrCreateCustomer = vi.fn().mockRejectedValue(new Error('offline'));
    useDataMock.mockReturnValue({
      ...useDataMock(),
      findOrCreateCustomer
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Vender reservado' }));
    });

    const storedDraft = JSON.parse(localStorage.getItem('pdv:draft:v1') || '{}');

    expect(window.location.hash).toBe('#/pdv/nova-venda');
    expect(storedDraft.draft.selectedClient).toBeUndefined();
    expect(storedDraft.draft).toMatchObject({
      selectedStore: 'store-1',
      cartItemIds: ['stk-reserved']
    });
    expect(toastMock.error).toHaveBeenCalledWith(
      'Não foi possível vincular o cliente da reserva. Selecione o cliente manualmente no PDV.'
    );
  });

  it('warns when the reservation deposit cannot be attached to the PDV draft', async () => {
    const baseData = useDataMock();
    useDataMock.mockReturnValue({
      ...baseData,
      stock: baseData.stock.map((item: any) =>
        item.id === 'stk-reserved'
          ? {
              ...item,
              reservation: { ...item.reservation, depositPaymentMethod: 'Outro' }
            }
          : item
      )
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Vender reservado' }));
    });

    const storedDraft = JSON.parse(localStorage.getItem('pdv:draft:v1') || '{}');

    expect(window.location.hash).toBe('#/pdv/nova-venda');
    expect(storedDraft.draft.payments).toEqual([]);
    expect(toastMock.error).toHaveBeenCalledWith(
      expect.stringContaining('O sinal de R$ 250 da reserva não pôde ser anexado automaticamente')
    );
  });

  it('edits an existing reservation through the transactional reserve RPC', async () => {
    const reserveStockItem = vi.fn().mockResolvedValue(undefined);
    const updateStockReservation = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      ...useDataMock(),
      reserveStockItem,
      updateStockReservation
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver detalhes de iPhone 15 Reservado/i }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Editar reserva' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Salvar reserva mock' }));
    });

    expect(reserveStockItem).toHaveBeenCalledWith('stk-reserved', {
      customerName: 'Cliente Reserva',
      customerPhone: '88999990000',
      expiresAt: '2026-06-20',
      depositAmount: 100,
      depositPaymentMethod: 'Pix',
      notes: 'Sinal confirmado'
    });
    expect(updateStockReservation).not.toHaveBeenCalled();
  });

  it('shows available devices ordered by model from highest to lowest', () => {
    useDataMock.mockReturnValue({
      stock: [
        {
          id: 'stk-14',
          type: DeviceType.IPHONE,
          model: 'iPhone 14',
          color: 'Preto',
          hasBox: false,
          capacity: '128 GB',
          imei: '141414141414141',
          condition: Condition.USED,
          status: StockStatus.AVAILABLE,
          batteryHealth: 85,
          storeId: 'store-1',
          purchasePrice: 3000,
          sellPrice: 3900,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-03'
        },
        {
          id: 'stk-16',
          type: DeviceType.IPHONE,
          model: 'iPhone 16',
          color: 'Branco',
          hasBox: true,
          capacity: '256 GB',
          imei: '161616161616161',
          condition: Condition.NEW,
          status: StockStatus.AVAILABLE,
          batteryHealth: 100,
          storeId: 'store-1',
          purchasePrice: 5800,
          sellPrice: 7000,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        },
        {
          id: 'stk-15',
          type: DeviceType.IPHONE,
          model: 'iPhone 15',
          color: 'Azul',
          hasBox: true,
          capacity: '128 GB',
          imei: '151515151515151',
          condition: Condition.USED,
          status: StockStatus.AVAILABLE,
          batteryHealth: 90,
          storeId: 'store-1',
          purchasePrice: 4200,
          sellPrice: 5200,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-02'
        }
      ],
      removeStockItem: vi.fn(),
      updateStockItem: vi.fn(),
      stores: [{ id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' }]
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    const table = screen.getByRole('table');
    const bodyRows = within(table).getAllByRole('row').slice(1);
    const modelOrder = bodyRows.map((row) => within(row).getAllByRole('button')[0]?.textContent || '');

    expect(modelOrder[0]).toContain('iPhone 16');
    expect(modelOrder[1]).toContain('iPhone 15');
    expect(modelOrder[2]).toContain('iPhone 14');
  });

  it('uses capacity first and battery health second when model is the same', () => {
    const baseStockItem = {
      type: DeviceType.IPHONE,
      model: 'iPhone 15',
      color: 'Preto',
      hasBox: true,
      imei: '',
      condition: Condition.USED,
      status: StockStatus.AVAILABLE,
      batteryHealth: 90,
      storeId: 'store-1',
      purchasePrice: 4000,
      sellPrice: 5000,
      maxDiscount: 0,
      warrantyType: WarrantyType.STORE,
      warrantyEnd: '',
      origin: '',
      notes: '',
      observations: '',
      costs: [],
      photos: []
    };

    useDataMock.mockReturnValue({
      stock: [
        {
          ...baseStockItem,
          id: 'stk-128',
          capacity: '128 GB',
          entryDate: '2026-02-07'
        },
        {
          ...baseStockItem,
          id: 'stk-512',
          capacity: '512 GB',
          entryDate: '2026-02-01'
        },
        {
          ...baseStockItem,
          id: 'stk-256-older',
          capacity: '256 GB',
          color: 'Azul',
          batteryHealth: 93,
          entryDate: '2026-02-05'
        },
        {
          ...baseStockItem,
          id: 'stk-256-newer',
          capacity: '256 GB',
          color: 'Branco',
          batteryHealth: 86,
          entryDate: '2026-02-06'
        }
      ],
      removeStockItem: vi.fn(),
      updateStockItem: vi.fn(),
      stores: [{ id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' }]
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    const table = screen.getByRole('table');
    const bodyRows = within(table).getAllByRole('row').slice(1);
    const orderedRowText = bodyRows.map((row) => within(row).getAllByRole('button')[0]?.textContent || '');

    expect(orderedRowText[0]).toContain('512 GB');
    expect(orderedRowText[1]).toContain('256 GB');
    expect(orderedRowText[2]).toContain('256 GB');
    expect(orderedRowText[3]).toContain('128 GB');
    expect(orderedRowText[1]).toContain('Azul');
    expect(orderedRowText[2]).toContain('Branco');
  });

  it('renders contextual empty state when filters return no rows', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.type(screen.getByPlaceholderText('Ex.: 13 256 azul, ou IMEI'), 'inexistente');

    expect(screen.getByText('Nenhum aparelho encontrado com os filtros atuais')).toBeInTheDocument();
    expect(screen.getByText('Ajuste filtros ou limpe a busca para visualizar mais itens.')).toBeInTheDocument();
  });

  it('prioritizes exact iPhone generation matches before variants in stock search', async () => {
    const user = userEvent.setup();
    const baseStockItem = {
      type: DeviceType.IPHONE,
      color: 'Preto',
      hasBox: true,
      capacity: '128 GB',
      condition: Condition.USED,
      status: StockStatus.AVAILABLE,
      batteryHealth: 90,
      storeId: 'store-1',
      purchasePrice: 3000,
      sellPrice: 3900,
      maxDiscount: 0,
      warrantyType: WarrantyType.STORE,
      warrantyEnd: '',
      origin: '',
      notes: '',
      observations: '',
      costs: [],
      photos: [],
      entryDate: '2026-02-01'
    };
    useDataMock.mockReturnValue({
      stock: [
        {
          ...baseStockItem,
          id: 'stk-14-imei-match',
          model: 'iPhone 14',
          imei: '001300000000000'
        },
        {
          ...baseStockItem,
          id: 'stk-13-pro-max',
          model: 'iPhone 13 Pro Max',
          imei: '130000000000003'
        },
        {
          ...baseStockItem,
          id: 'stk-13-pro',
          model: 'iPhone 13 Pro',
          imei: '130000000000002'
        },
        {
          ...baseStockItem,
          id: 'stk-13',
          model: 'iPhone 13',
          imei: '130000000000001'
        }
      ],
      removeStockItem: vi.fn(),
      updateStockItem: vi.fn(),
      stores: [{ id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' }]
    });
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.type(screen.getByPlaceholderText('Ex.: 13 256 azul, ou IMEI'), '13');

    const table = screen.getByRole('table');
    const bodyRows = within(table).getAllByRole('row').slice(1);
    const modelOrder = bodyRows.map((row) => within(row).getAllByRole('button')[0]?.textContent || '');

    expect(modelOrder).toHaveLength(3);
    expect(modelOrder[0]).toContain('iPhone 13');
    expect(modelOrder[0]).not.toContain('Pro');
    expect(modelOrder[1]).toContain('iPhone 13 Pro');
    expect(modelOrder[1]).not.toContain('Max');
    expect(modelOrder[2]).toContain('iPhone 13 Pro Max');
    expect(modelOrder.join(' ')).not.toContain('iPhone 14');
  });

  it('hides insert, update and delete inventory actions when permission is read-only', async () => {
    usePermissionsMock.mockReturnValue({
      can: vi.fn((_key: string, action = 'visible') => action === 'visible')
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(screen.queryByRole('button', { name: 'Adicionar Aparelho' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Editar iPhone 16/i })).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByText('iPhone 16'));
    });
    expect(screen.queryByRole('button', { name: 'Confirmar exclusao mock' })).not.toBeInTheDocument();
  });

  it('opens desktop context actions for an inventory row', async () => {
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    const row = screen.getByText('iPhone 16').closest('tr');
    expect(row).not.toBeNull();

    await act(async () => {
      fireEvent.contextMenu(row!, { clientX: 160, clientY: 220 });
    });

    expect(screen.getByRole('menu', { name: /Ações de iPhone 16/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Ver detalhes' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Reservar' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Copiar IMEI/Serial' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Copiar resumo' })).toBeInTheDocument();
  });

  it('omits edit actions from the inventory context menu for read-only users', async () => {
    usePermissionsMock.mockReturnValue({
      can: vi.fn((_key: string, action = 'visible') => action === 'visible')
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    const row = screen.getByText('iPhone 16').closest('tr');
    expect(row).not.toBeNull();

    await act(async () => {
      fireEvent.contextMenu(row!, { clientX: 160, clientY: 220 });
    });

    expect(screen.getByRole('menu', { name: /Ações de iPhone 16/i })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Reservar' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Ver detalhes' })).toBeInTheDocument();
  });

  it('carries the simulated trade-in to the reservation and forgets it on the next one', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByText('iPhone 16'));
    await user.click(await screen.findByRole('button', { name: 'Reservar com esta simulação' }));

    expect(screen.getByRole('dialog', { name: 'Reservar aparelho' })).toHaveTextContent('Troca iPhone 11 64GB = 2400');
    expect(screen.queryByRole('dialog', { name: 'Detalhes do aparelho' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar reserva sem mensagem mock' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reservar aparelho' })).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Disponíveis' }));
    await user.click(screen.getByRole('button', { name: /Reservar iPhone 14/i }));
    expect(screen.getByRole('dialog', { name: 'Reservar aparelho' })).toHaveTextContent('Sem troca');
  });

  it('does not offer the reservation from a simulation without the reservation permission', async () => {
    const user = userEvent.setup();
    usePermissionsMock.mockReturnValue({ can: vi.fn((key: string) => key !== 'inventory_reserve') });
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByText('iPhone 16'));
    expect(await screen.findByRole('dialog', { name: 'Detalhes do aparelho' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reservar com esta simulação' })).not.toBeInTheDocument();
  });

  it('filters by storage tap on top of the search and clears it with "Limpar filtros"', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    const storage = screen.getByRole('group', { name: 'Armazenamento' });
    expect(within(storage).getAllByRole('button').map((button) => button.textContent)).toEqual(['Qualquer GB', '128 GB', '256 GB']);

    await user.click(within(storage).getByRole('button', { name: '128 GB' }));
    expect(screen.getByText('iPhone 14')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 16')).not.toBeInTheDocument();
    expect(screen.getByText('Armazenamento: 128 GB')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Buscar no estoque'), 'iphone 16');
    expect(screen.queryByText('iPhone 14')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByText('iPhone 16')).toBeInTheDocument();
    expect(screen.getByText('iPhone 14')).toBeInTheDocument();
    expect(within(storage).getByRole('button', { name: 'Qualquer GB' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters quick store options for available and preparation tabs', async () => {
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Matriz Sobral' }));
    });
    expect(screen.getByText('iPhone 14')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 16')).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Em Preparação' }));
    });
    expect(screen.getByText('iPhone 13')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 12')).not.toBeInTheDocument();
  });

  it('dynamically renders store filter buttons when new stores are added to the system', async () => {
    useDataMock.mockReturnValue({
      ...useDataMock(),
      stores: [
        { id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' },
        { id: 'store-2', name: 'Matriz Sobral', city: 'Sobral' },
        { id: 'store-3', name: 'Loja Juazeiro', city: 'Juazeiro do Norte' }
      ],
      stock: [
        {
          id: 'stk-juazeiro',
          type: DeviceType.IPHONE,
          model: 'iPhone 15 Pro',
          capacity: '256 GB',
          color: 'Titânio',
          condition: Condition.USED,
          batteryHealth: 90,
          status: StockStatus.AVAILABLE,
          buyPrice: 4000,
          sellPrice: 5200,
          storeId: 'store-3',
          warrantyType: WarrantyType.STORE,
          entryDate: '2026-03-01'
        }
      ]
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    expect(screen.getByRole('button', { name: 'Loja Juazeiro' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Loja Juazeiro' }));
    });

    expect(screen.getByText('iPhone 15 Pro')).toBeInTheDocument();
  });

  it('hides condition filters when viewing preparation stock', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Novo' }));
    expect(screen.getByText('iPhone 16')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 14')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Em Preparação' }));

    expect(screen.queryByRole('button', { name: 'Novo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Seminovo' })).not.toBeInTheDocument();
    expect(screen.getByText('iPhone 13')).toBeInTheDocument();
    expect(screen.getByText('iPhone 12')).toBeInTheDocument();
  });

  const readSharedWhatsAppText = () => {
    const [url] = vi.mocked(window.open).mock.calls[0];
    return decodeURIComponent(String(url).replace('https://wa.me/?text=', ''));
  };

  it('shares the complete available stock on WhatsApp with installments, without preparation items', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: /WhatsApp/i }));
    const sheet = screen.getByRole('dialog');
    await user.click(within(sheet).getByRole('radio', { name: /Todo o estoque disponível/i }));
    await user.click(within(sheet).getByRole('radio', { name: 'À vista + parcelado' }));
    await user.click(within(sheet).getByRole('radio', { name: '12x' }));
    expect(window.open).not.toHaveBeenCalled();
    await user.click(within(sheet).getByRole('button', { name: 'Abrir no WhatsApp' }));

    expect(window.open).toHaveBeenCalledTimes(1);
    const sharedText = readSharedWhatsAppText();

    expect(sharedText).toContain('*📱 LISTA DE ESTOQUE*');
    expect(sharedText).toMatch(/🆕 \*NOVOS\*\n.*iPhone 16.*\n♻️ \*SEMINOVOS\*\n.*iPhone 14/s);
    expect(sharedText).toContain('🔋 100%');
    expect(sharedText).toMatch(/💰 À vista R\$\s+6\.700,00/);
    expect(sharedText).toContain('💳 12x de R$');
    expect(sharedText).not.toContain('iPhone 15 Reservado');
    expect(sharedText).not.toContain('iPhone 13');
    expect(sharedText).not.toContain('iPhone 12');
  });

  it('shares only cash prices when the user picks "Só à vista"', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: /WhatsApp/i }));
    const sheet = screen.getByRole('dialog');
    await user.click(within(sheet).getByRole('radio', { name: 'Só à vista' }));

    expect(within(sheet).queryByRole('radio', { name: '12x' })).not.toBeInTheDocument();
    expect(within(sheet).getByTestId('share-preview').textContent).not.toContain('💳');

    await user.click(within(sheet).getByRole('button', { name: 'Abrir no WhatsApp' }));

    const sharedText = readSharedWhatsAppText();
    expect(sharedText).toMatch(/💰 À vista R\$\s+6\.700,00/);
    expect(sharedText).not.toContain('💳');
  });

  it('picks devices across filters, marks all visible ones and shares only the selection', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: /WhatsApp/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('radio', { name: /Aparelhos que eu escolher/i }));

    const banner = screen.getByLabelText('Banner flutuante da seleção para compartilhar');
    expect(banner.parentElement).toBe(document.body);
    expect(within(banner).getByRole('button', { name: 'Continuar' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Matriz Fortaleza' }));
    await user.click(screen.getByRole('button', { name: /Selecionar iPhone 16/i }));
    expect(screen.getByText('1 selecionado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Matriz Sobral' }));
    expect(screen.getByText('1 selecionado')).toBeInTheDocument();
    await user.click(within(banner).getByRole('button', { name: /Marcar os da tela/i }));
    expect(screen.getByText('2 selecionados')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Buscar no estoque'), { target: { value: 'iPhone 16' } });
    expect(screen.getByText('2 selecionados')).toBeInTheDocument();

    await user.click(within(banner).getByRole('button', { name: 'Continuar' }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByRole('radio', { name: /Aparelhos que eu escolher/i })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(sheet).getByRole('button', { name: 'Abrir no WhatsApp' }));

    const sharedText = readSharedWhatsAppText();
    expect(sharedText).toContain('iPhone 16');
    expect(sharedText).toContain('iPhone 14');
  });

  it('builds Instagram share text with battery emoji only, one item per line, and at most 1000 characters', () => {
    const manyItems = Array.from({ length: 80 }, (_, index) => ({
      id: `stk-share-${index}`,
      type: DeviceType.IPHONE,
      model: `iPhone ${16 - (index % 5)}`,
      color: index % 2 === 0 ? 'Preto' : 'Branco',
      hasBox: true,
      capacity: `${128 + (index % 4) * 128} GB`,
      imei: '',
      condition: index % 3 === 0 ? Condition.NEW : Condition.USED,
      status: StockStatus.AVAILABLE,
      batteryHealth: 100 - (index % 20),
      storeId: 'store-1',
      purchasePrice: 3000,
      sellPrice: 4500 + index,
      maxDiscount: 0,
      warrantyType: WarrantyType.STORE,
      warrantyEnd: '',
      origin: '',
      notes: '',
      observations: '',
      costs: [],
      photos: [],
      entryDate: '2026-02-01'
    }));

    const text = buildStockShareText(manyItems, 'instagram', { installments: 12, feeRate: 10.9 });

    expect(text).toContain('Novos:');
    expect(text).toContain('Seminovos:');
    expect(text).toMatch(/Novos:\n.*🔋.*\nSeminovos:/s);
    expect(text).toContain('À vista R$');
    expect(text).toContain('12x de R$');
    expect(text).not.toMatch(/[📱🆕♻️💰]/u);
    expect(text.length).toBeLessThanOrEqual(1000);
  });

  it('reports backend delete failures instead of showing success', async () => {
    const user = userEvent.setup();
    const removeStockItem = vi.fn().mockRejectedValue(new Error('violates foreign key'));
    useDataMock.mockReturnValue({
      stock: [
        {
          id: 'stk-delete',
          type: DeviceType.IPHONE,
          model: 'iPhone 16',
          color: 'Branco',
          hasBox: true,
          capacity: '256 GB',
          imei: '111111111111111',
          condition: Condition.NEW,
          status: StockStatus.AVAILABLE,
          batteryHealth: 100,
          storeId: 'store-1',
          purchasePrice: 5500,
          sellPrice: 6700,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        }
      ],
      removeStockItem,
      updateStockItem: vi.fn(),
      stores: [{ id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' }]
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: 'Editar iPhone 16' }));
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusao mock' }));

    expect(removeStockItem).toHaveBeenCalledWith('stk-delete');
    expect(toastMock.error).toHaveBeenCalledWith('violates foreign key');
    expect(toastMock.success).not.toHaveBeenCalledWith('Aparelho excluido.');
  });

  it('moves an edited stock item to Em Uso', async () => {
    const user = userEvent.setup();
    const updateStockItem = vi.fn().mockResolvedValue(undefined);
    useDataMock.mockReturnValue({
      stock: [
        {
          id: 'stk-in-use',
          type: DeviceType.IPHONE,
          model: 'iPhone 16',
          color: 'Branco',
          hasBox: true,
          capacity: '256 GB',
          imei: '161616161616161',
          condition: Condition.NEW,
          status: StockStatus.AVAILABLE,
          batteryHealth: 100,
          storeId: 'store-1',
          purchasePrice: 5800,
          sellPrice: 7000,
          maxDiscount: 0,
          warrantyType: WarrantyType.STORE,
          warrantyEnd: '',
          origin: '',
          notes: '',
          observations: '',
          costs: [],
          photos: [],
          entryDate: '2026-02-01'
        }
      ],
      removeStockItem: vi.fn(),
      updateStockItem,
      stores: [{ id: 'store-1', name: 'Matriz Fortaleza', city: 'Fortaleza' }]
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await user.click(screen.getByRole('button', { name: /Editar iPhone 16/i }));
    await user.click(screen.getByRole('button', { name: 'Adicionar em Uso' }));

    expect(updateStockItem).toHaveBeenCalledWith('stk-in-use', { status: StockStatus.IN_USE });
    expect(toastMock.success).toHaveBeenCalledWith('Aparelho movido para Em Uso.');
  });

  it('starts PDV sale directly when clicking the "Vender reservado" quick action button', async () => {
    const findOrCreateCustomer = vi.fn().mockResolvedValue({
      id: 'cust-res-1',
      name: 'CLIENTE ANTIGO',
      phone: '88988887777',
      purchases: 0,
      totalSpent: 0
    });
    useDataMock.mockReturnValue({
      ...useDataMock(),
      findOrCreateCustomer
    });

    render(<MemoryRouter><Inventory /></MemoryRouter>);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reservado' }));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Vender iPhone 15 Reservado reservado/i }));
    });

    expect(window.location.hash).toBe('#/pdv/nova-venda');
    const storedDraft = JSON.parse(localStorage.getItem('pdv:draft:v1') || '{}');
    expect(storedDraft.draft?.cartItemIds).toContain('stk-reserved');
  });
});

