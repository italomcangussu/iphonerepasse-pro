import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CARD_FEE_SETTINGS } from '../utils/cardFees';
import { Condition, DeviceType, StockStatus, WarrantyType, type StockItem } from '../types';
import { StockSimulatorModal } from './StockSimulatorModal';

const toastMock = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
};
let writeTextMock: ReturnType<typeof vi.fn>;

vi.mock('./ui/ToastProvider', () => ({
  useToast: () => toastMock,
}));

const stockItem: StockItem = {
  id: 'stock-1',
  type: DeviceType.IPHONE,
  model: 'iPhone 17 Pro Max',
  capacity: '512GB',
  color: 'Azul',
  imei: '123456789012345',
  condition: Condition.NEW,
  status: StockStatus.AVAILABLE,
  storeId: 'store-1',
  purchasePrice: 8000,
  sellPrice: 9950,
  maxDiscount: 0,
  warrantyType: WarrantyType.STORE,
  costs: [],
  photos: [],
  entryDate: '2026-06-03',
};

const tradeInValues = [
  {
    id: 'value-1',
    model: 'iPhone 15 Pro Max',
    capacity: '256GB',
    baseValue: 4100,
    isActive: true,
    createdAt: '2026-06-03T12:00:00.000Z',
    updatedAt: '2026-06-03T12:00:00.000Z',
  },
  {
    id: 'value-2',
    model: 'iPhone 13',
    capacity: '128GB',
    baseValue: 1700,
    isActive: true,
    createdAt: '2026-06-03T12:00:00.000Z',
    updatedAt: '2026-06-03T12:00:00.000Z',
  },
];

const tradeInAdjustments = [
  {
    id: 'adj-1',
    label: 'Marcas de uso',
    model: 'iPhone 15 Pro Max',
    capacity: null,
    amountDelta: -500,
    isActive: true,
    createdAt: '2026-06-03T12:00:00.000Z',
    updatedAt: '2026-06-03T12:00:00.000Z',
  },
];

const renderSimulator = () => render(
  <StockSimulatorModal
    open
    onClose={vi.fn()}
    item={stockItem}
    simulatorTradeInValues={tradeInValues}
    simulatorTradeInAdjustments={tradeInAdjustments}
    cardFeeSettings={DEFAULT_CARD_FEE_SETTINGS}
  />,
);

const renderSimulatorWithRerender = () => render(
  <StockSimulatorModal
    open
    onClose={vi.fn()}
    item={stockItem}
    simulatorTradeInValues={tradeInValues}
    simulatorTradeInAdjustments={tradeInAdjustments}
    cardFeeSettings={DEFAULT_CARD_FEE_SETTINGS}
  />,
);

const pinClipboardMock = () => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: writeTextMock,
    },
  });
};

describe('StockSimulatorModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: writeTextMock,
      },
    });
    window.open = vi.fn();
  });

  it('opens in Dados and advances to Parcelas with 18x selected by default', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    expect(screen.getByRole('button', { name: /Dados/i })).toHaveAttribute('aria-current', 'step');

    await user.click(screen.getByRole('button', { name: /Continuar/i }));

    expect(screen.getByRole('button', { name: /Parcelas/i })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByLabelText('Enviar até')).toHaveValue(18);
    expect(screen.getByText('18 parcela(s) na mensagem')).toBeInTheDocument();
  });

  it('uses an extra-wide dialog and keeps the chosen device as a clear summary reference', () => {
    renderSimulator();

    expect(screen.getByTestId('modal-dialog')).toHaveClass('md:max-w-[1240px]');
    expect(screen.getAllByText('iPhone 17 Pro Max 512GB Azul')).toHaveLength(1);
    const summary = screen.getByLabelText('Resumo da simulação');
    expect(within(summary).getByText('Preço do aparelho')).toBeInTheDocument();
    expect(within(summary).getAllByText('R$ 9.950,00').length).toBeGreaterThan(0);
    expect(screen.getByRole('group', { name: 'Trade-in' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Pagamento' })).toBeInTheDocument();
  });

  it('copies only installments from 1x to the selected limit', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.clear(screen.getByLabelText('Enviar até'));
    await user.type(screen.getByLabelText('Enviar até'), '12');
    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Copiar para CRM/i }));

    const copied = String(writeTextMock.mock.calls[0][0]);
    expect(copied).toContain('*12x*');
    expect(copied).not.toContain('*13x*');
  });

  it('opens WhatsApp with filtered installments when saída is WhatsApp', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.selectOptions(screen.getByLabelText('Saída'), 'whatsapp');
    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.clear(screen.getByLabelText('Enviar até'));
    await user.type(screen.getByLabelText('Enviar até'), '12');
    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Abrir WhatsApp/i }));

    expect(window.open).toHaveBeenCalledWith(expect.stringContaining('https://wa.me/?text='), '_blank', 'noopener,noreferrer');
    const openedUrl = String(vi.mocked(window.open).mock.calls[0][0]);
    const message = decodeURIComponent(openedUrl.replace('https://wa.me/?text=', ''));
    expect(message).toContain('*12x*');
    expect(message).not.toContain('*13x*');
  });

  it('lets the user edit the simulator message before sharing it on WhatsApp', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.selectOptions(screen.getByLabelText('Saída'), 'whatsapp');
    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Continuar/i }));

    const editor = screen.getByLabelText('Texto da simulação');
    expect(editor).toHaveValue();
    expect((editor as HTMLTextAreaElement).value).toContain('iPhone 17 Pro Max 512GB Azul');
    await user.clear(editor);
    await user.type(editor, 'Mensagem revisada pelo vendedor');
    await user.click(screen.getByRole('button', { name: /Abrir WhatsApp/i }));

    const openedUrl = String(vi.mocked(window.open).mock.calls[0][0]);
    const message = decodeURIComponent(openedUrl.replace('https://wa.me/?text=', ''));
    expect(message).toBe('Mensagem revisada pelo vendedor');
  });

  it('keeps a manually edited received value when trade-in data is re-fetched (app foreground resync)', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    const { rerender } = renderSimulatorWithRerender();

    await user.selectOptions(screen.getByLabelText('Modelo do trade-in'), 'iPhone 15 Pro Max');
    await user.selectOptions(screen.getByLabelText('Armazenamento'), '256GB');

    const receivedValue = screen.getByLabelText('Valor final recebido');
    expect(receivedValue).toHaveValue('4100');

    await user.clear(receivedValue);
    await user.type(receivedValue, '3900');
    expect(receivedValue).toHaveValue('3900');

    // Simulate a background data resync: DataProvider hands down brand-new array references
    // with identical content (as happens on visibilitychange/window focus).
    rerender(
      <StockSimulatorModal
        open
        onClose={vi.fn()}
        item={stockItem}
        simulatorTradeInValues={[...tradeInValues.map((rule) => ({ ...rule }))]}
        simulatorTradeInAdjustments={[...tradeInAdjustments.map((rule) => ({ ...rule }))]}
        cardFeeSettings={DEFAULT_CARD_FEE_SETTINGS}
      />,
    );

    expect(screen.getByLabelText('Valor final recebido')).toHaveValue('3900');
  });

  it('re-derives the received value when the device selection changes after a manual edit', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.selectOptions(screen.getByLabelText('Modelo do trade-in'), 'iPhone 15 Pro Max');
    await user.selectOptions(screen.getByLabelText('Armazenamento'), '256GB');

    const receivedValue = screen.getByLabelText('Valor final recebido');
    await user.clear(receivedValue);
    await user.type(receivedValue, '3900');
    expect(receivedValue).toHaveValue('3900');

    // Changing the capacity is a deliberate device change, so the base value should re-apply.
    await user.selectOptions(screen.getByLabelText('Armazenamento'), '');
    await user.selectOptions(screen.getByLabelText('Armazenamento'), '256GB');

    expect(screen.getByLabelText('Valor final recebido')).toHaveValue('4100');
  });

  it('copies the edited simulator text from the message preview', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Continuar/i }));

    const editor = screen.getByLabelText('Texto da simulação');
    await user.clear(editor);
    await user.type(editor, 'Texto ajustado para copiar');
    await user.click(screen.getByRole('button', { name: 'Copiar texto da simulação' }));

    expect(writeTextMock).toHaveBeenCalledWith('Texto ajustado para copiar');
    expect(toastMock.success).toHaveBeenCalledWith('Texto da simulação copiado.');
  });
});

describe('StockSimulatorModal — aparelho fictício e troca com vários aparelhos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    window.open = vi.fn();
  });

  const tradeInCard = (position: number) => within(screen.getByRole('group', { name: `Aparelho ${position} da troca` }));

  const fillCatalogTradeIn = async (
    user: ReturnType<typeof userEvent.setup>,
    position: number,
    model: string,
    capacity: string,
  ) => {
    const card = tradeInCard(position);
    await user.selectOptions(card.getByLabelText('Modelo do trade-in'), model);
    await user.selectOptions(card.getByLabelText('Armazenamento'), capacity);
  };

  it('simula um aparelho fora do estoque com preço próprio', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.click(screen.getByRole('tab', { name: 'Outro aparelho' }));

    const deviceInput = screen.getByLabelText('Aparelho');
    expect(deviceInput).toHaveValue('iPhone 17 Pro Max 512GB Azul');
    await user.clear(deviceInput);
    await user.type(deviceInput, 'iPhone 18 Pro 1TB Titânio');
    const priceInput = screen.getByLabelText('Preço de venda');
    await user.clear(priceInput);
    await user.type(priceInput, '12000');

    const summary = within(screen.getByLabelText('Resumo da simulação'));
    expect(summary.getByText('iPhone 18 Pro 1TB Titânio')).toBeInTheDocument();
    expect(summary.getByText('Fora do estoque')).toBeInTheDocument();
    expect(summary.getAllByText('R$ 12.000,00').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Continuar/i }));

    expect((screen.getByLabelText('Texto da simulação') as HTMLTextAreaElement).value)
      .toContain('iPhone 18 Pro 1TB Titânio R$ 12.000,00');
  });

  it('soma dois aparelhos na troca e mostra o total', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await fillCatalogTradeIn(user, 1, 'iPhone 15 Pro Max', '256GB');
    await user.click(screen.getByRole('button', { name: 'Adicionar aparelho' }));
    await fillCatalogTradeIn(user, 2, 'iPhone 13', '128GB');

    expect(tradeInCard(2).getByLabelText('Valor final recebido')).toHaveValue('1700');
    expect(screen.getByText('Total da troca')).toBeInTheDocument();

    const summary = within(screen.getByLabelText('Resumo da simulação'));
    expect(summary.getByText('-R$ 5.800,00')).toBeInTheDocument();
    expect(summary.getAllByText('R$ 4.150,00').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Continuar/i }));

    const message = (screen.getByLabelText('Texto da simulação') as HTMLTextAreaElement).value;
    expect(message).toContain('📲 iPhone 15 Pro Max 256GB R$ 4.100,00');
    expect(message).toContain('📲 iPhone 13 128GB R$ 1.700,00');
    expect(message).toContain('🔁 Total da troca: R$ 5.800,00');
  });

  it('aceita na troca um aparelho que não está na tabela de valores', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await user.click(tradeInCard(1).getByRole('tab', { name: 'Fora da tabela' }));
    await user.type(tradeInCard(1).getByLabelText('Modelo do trade-in'), 'Galaxy S23');
    await user.type(tradeInCard(1).getByLabelText('Armazenamento'), '256GB');
    await user.type(tradeInCard(1).getByLabelText('Valor final recebido'), '1800');

    expect(tradeInCard(1).getByText('fora da tabela')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Resumo da simulação')).getByText('-R$ 1.800,00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    await user.click(screen.getByRole('button', { name: /Continuar/i }));

    expect((screen.getByLabelText('Texto da simulação') as HTMLTextAreaElement).value)
      .toContain('📲 Galaxy S23 256GB R$ 1.800,00');
  });

  it('mostra o erro dentro do card do aparelho incompleto', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await fillCatalogTradeIn(user, 1, 'iPhone 13', '128GB');
    await user.click(screen.getByRole('button', { name: 'Adicionar aparelho' }));
    await user.selectOptions(tradeInCard(2).getByLabelText('Modelo do trade-in'), 'iPhone 15 Pro Max');

    expect(tradeInCard(2).getByRole('alert')).toHaveTextContent('Aparelho 2 — Informe modelo e armazenamento');
    expect(tradeInCard(1).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('remove um aparelho da troca e recalcula o saldo', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    renderSimulator();

    await fillCatalogTradeIn(user, 1, 'iPhone 15 Pro Max', '256GB');
    await user.click(screen.getByRole('button', { name: 'Adicionar aparelho' }));
    await fillCatalogTradeIn(user, 2, 'iPhone 13', '128GB');

    await user.click(screen.getByRole('button', { name: 'Remover aparelho 2 da troca' }));

    expect(screen.queryByRole('group', { name: 'Aparelho 2 da troca' })).not.toBeInTheDocument();
    const summary = within(screen.getByLabelText('Resumo da simulação'));
    expect(summary.getByText('-R$ 4.100,00')).toBeInTheDocument();
  });

  it('abre sem item e simula um aparelho escolhido do estoque', async () => {
    const user = userEvent.setup({ writeToClipboard: false });
    pinClipboardMock();
    const otherItem: StockItem = { ...stockItem, id: 'stock-2', model: 'iPhone 16', capacity: '128GB', color: 'Preto', sellPrice: 4500 };
    render(
      <StockSimulatorModal
        open
        onClose={vi.fn()}
        stockItems={[stockItem, otherItem]}
        simulatorTradeInValues={tradeInValues}
        cardFeeSettings={DEFAULT_CARD_FEE_SETTINGS}
      />,
    );

    const picker = screen.getByLabelText('Aparelho do estoque');
    expect(picker).toHaveValue('');
    await user.selectOptions(picker, 'stock-2');

    const summary = within(screen.getByLabelText('Resumo da simulação'));
    expect(summary.getAllByText('R$ 4.500,00').length).toBeGreaterThan(0);
  });

  it('sem estoque disponível começa no modo outro aparelho', () => {
    render(
      <StockSimulatorModal
        open
        onClose={vi.fn()}
        cardFeeSettings={DEFAULT_CARD_FEE_SETTINGS}
      />,
    );

    expect(screen.getByPlaceholderText('iPhone 16 Pro Max 256GB')).toBeInTheDocument();
  });

  describe('reservar com esta simulação', () => {
    const reserveButtonName = 'Reservar com esta simulação';
    const renderWithReserve = (item: StockItem = stockItem, onReserve?: ReturnType<typeof vi.fn>) => render(
      <StockSimulatorModal
        open
        onClose={vi.fn()}
        item={item}
        simulatorTradeInValues={tradeInValues}
        simulatorTradeInAdjustments={tradeInAdjustments}
        cardFeeSettings={DEFAULT_CARD_FEE_SETTINGS}
        onReserve={onReserve}
      />,
    );

    it('leva o aparelho e a troca com o valor final, sem levar a entrada simulada', async () => {
      const user = userEvent.setup();
      const onReserve = vi.fn();
      renderWithReserve(stockItem, onReserve);

      await user.selectOptions(screen.getByLabelText('Modelo do trade-in'), 'iPhone 15 Pro Max');
      await user.selectOptions(screen.getByLabelText('Armazenamento'), '256GB');
      await user.clear(screen.getByLabelText('Valor final recebido'));
      await user.type(screen.getByLabelText('Valor final recebido'), '2400');
      expect(screen.queryByRole('button', { name: reserveButtonName })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Continuar/i }));
      await user.click(screen.getByRole('button', { name: reserveButtonName }));

      expect(onReserve).toHaveBeenCalledTimes(1);
      const [item, tradeIns] = onReserve.mock.calls[0];
      expect(item.id).toBe('stock-1');
      expect(tradeIns).toEqual([expect.objectContaining({ label: 'iPhone 15 Pro Max 256GB', receivedValue: 2400 })]);
    });

    it('não aparece para aparelho já reservado', async () => {
      const user = userEvent.setup();
      renderWithReserve({ ...stockItem, status: StockStatus.RESERVED }, vi.fn());
      await user.click(screen.getByRole('button', { name: /Continuar/i }));
      expect(screen.queryByRole('button', { name: reserveButtonName })).not.toBeInTheDocument();
    });

    it('não aparece para quem não pode reservar', async () => {
      const user = userEvent.setup();
      renderWithReserve();
      await user.click(screen.getByRole('button', { name: /Continuar/i }));
      expect(screen.queryByRole('button', { name: reserveButtonName })).not.toBeInTheDocument();
    });

    it('não aparece na simulação livre, mesmo partindo de um aparelho do estoque', async () => {
      const user = userEvent.setup();
      renderWithReserve(stockItem, vi.fn());
      await user.click(screen.getByRole('tab', { name: 'Outro aparelho' }));
      await user.click(screen.getByRole('button', { name: /Continuar/i }));
      expect(screen.queryByRole('button', { name: reserveButtonName })).not.toBeInTheDocument();
    });
  });
});
