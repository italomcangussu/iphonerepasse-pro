import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Calculator from './Calculator';

const toastInfoMock = vi.fn();
const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();

vi.mock('../components/ui/ToastProvider', () => ({
  useToast: () => ({
    info: toastInfoMock,
    success: toastSuccessMock,
    error: toastErrorMock,
    confirm: vi.fn(),
    dismiss: vi.fn(),
    clear: vi.fn()
  })
}));

describe('Calculator page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('simulates the 1x Visa/Master installment from the desired net amount', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    await user.type(screen.getByLabelText('Valor da Venda (Quero Receber)'), '1000');

    expect(screen.getByRole('heading', { name: /Calculadora de Taxas/i })).toBeInTheDocument();
    expect(screen.getAllByText('R$ 1.030,82').length).toBeGreaterThan(0);
  });

  it('updates the simulation when switching to Elo/Hiper rates', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    await user.type(screen.getByLabelText('Valor da Venda (Quero Receber)'), '1000');
    await user.click(screen.getByRole('button', { name: /Elo \/ Hiper/i }));

    expect(screen.getAllByText('R$ 1.041,56').length).toBeGreaterThan(0);
  });

  it('simula no link de pagamento só até 12x, com as taxas do link', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    await user.type(screen.getByLabelText('Valor da Venda (Quero Receber)'), '1000');
    await user.click(screen.getByRole('button', { name: /Link de pagamento/i }));

    // 1x a 4,2%: 1000 / (1 - 0,042)
    expect(screen.getAllByText('R$ 1.043,84').length).toBeGreaterThan(0);
    expect(screen.getByText('12x')).toBeInTheDocument();
    expect(screen.queryByText('13x')).not.toBeInTheDocument();
  });

  it('simula no débito com uma linha só, à vista', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    await user.type(screen.getByLabelText('Valor da Venda (Quero Receber)'), '1000');
    await user.click(screen.getByRole('button', { name: /Débito/i }));

    // 1,87%: 1000 / (1 - 0,0187)
    expect(screen.getAllByText('R$ 1.019,06').length).toBeGreaterThan(0);
    expect(screen.queryByText('2x')).not.toBeInTheDocument();
  });

  it('oferece a bandeira Amex com tabela própria, editável em Configurar taxas', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    await user.type(screen.getByLabelText('Valor da Venda (Quero Receber)'), '1000');
    await user.click(screen.getByRole('button', { name: /Amex/i }));
    expect(screen.getAllByText('R$ 1.041,56').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Configurar taxas/i }));
    const firstRate = screen.getByLabelText('Taxa Amex 1x');
    await user.clear(firstRate);
    await user.type(firstRate, '5');
    await user.click(screen.getByRole('button', { name: 'Salvar Alterações' }));

    // 5%: 1000 / 0,95
    expect(screen.getAllByText('R$ 1.052,63').length).toBeGreaterThan(0);
    expect(JSON.parse(window.localStorage.getItem('calc_rates_amex') || '[]')[0]).toBe(5);
  });

  it('shows feedback when copying without an amount', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    await user.click(screen.getByRole('button', { name: 'Copiar texto' }));

    expect(toastInfoMock).toHaveBeenCalledWith('Informe um valor para gerar a simulação.');
  });

  it('accepts decimals typed with comma smoothly', async () => {
    const user = userEvent.setup();

    render(<Calculator />);

    const input = screen.getByLabelText('Valor da Venda (Quero Receber)');
    await user.type(input, '1500,50');

    expect(input).toHaveValue('1500,50');
    expect(screen.getAllByText('R$ 1.546,75').length).toBeGreaterThan(0);
  });
});
