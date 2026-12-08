import type { PaymentMethod, StockItem } from '../../types';
import { formatCurrency } from './pdvFormat';
import { sanitizeReservationDepositPayments } from './pdvDraft';
import { isReservationTradeInIncomplete, keepActiveReservationTradeIns, type PdvTradeInItem } from './reservationTradeIns';
import type { FieldErrors } from './stepValidation';
import type { ClientPaymentMode } from './summary/clientRefund';

export type FinishSaleState = {
  step: number;
  selectedSeller: string;
  selectedStore: string;
  selectedClient: string;
  cartItems: StockItem[];
  /** Carrinho com o estado atual do estoque (reserva viva ou não). */
  liveCartItems: StockItem[];
  payments: PaymentMethod[];
  tradeInItems: PdvTradeInItem[];
  negotiatedSubtotal: number;
  clientOwedAmount: number;
  clientPaymentMode: ClientPaymentMode;
  clientPaymentAccount: string;
  hasPaymentPending: boolean;
  hasPaymentOverage: boolean;
};

/** O que a tela faz além de mostrar o erro. */
export type FinishSaleCorrection =
  | { kind: 'removePayments'; payments: PaymentMethod[] }
  | { kind: 'replaceTradeIns'; tradeIns: PdvTradeInItem[] }
  | { kind: 'backToCart' };

export type FinishSaleIssue = {
  fieldErrors?: FieldErrors;
  toast?: string;
  correction?: FinishSaleCorrection;
};

type Rule = (state: FinishSaleState) => FinishSaleIssue | null;

const issueIf = (condition: boolean, issue: FinishSaleIssue): FinishSaleIssue | null => (condition ? issue : null);

const hasDepositPayment = (payments: PaymentMethod[], item: StockItem): boolean =>
  payments.some((payment) => (
    payment.source === 'reservation_deposit' &&
    payment.reservationId === item.reservation?.id &&
    payment.reservationDepositTransactionId === item.reservation?.depositTransactionId
  ));

/** Reserva ativa com sinal pago precisa entrar na venda como pagamento. */
const missingDeposit: Rule = ({ liveCartItems, payments }) => {
  const missing = liveCartItems.find((item) => {
    const reservation = item.reservation;
    return reservation?.status === 'active' &&
      (reservation.depositAmount || 0) > 0 &&
      !!reservation.depositTransactionId &&
      !hasDepositPayment(payments, item);
  });
  return issueIf(Boolean(missing), {
    fieldErrors: { payment: 'Inclua o sinal já pago da reserva.' },
    toast: 'Inclua o sinal já pago da reserva antes de finalizar a venda.'
  });
};

/** Sinal estornado/retido depois de entrar na venda criaria um pagamento fantasma. */
const staleDeposit: Rule = ({ payments, liveCartItems }) => {
  const { removed } = sanitizeReservationDepositPayments(payments, liveCartItems);
  return issueIf(removed.length > 0, {
    fieldErrors: { payment: 'O sinal da reserva não é mais válido.' },
    toast: 'O sinal desta reserva foi estornado ou retido. Ele foi removido — refaça o pagamento.',
    correction: { kind: 'removePayments', payments: removed }
  });
};

const cancelledTradeIn: Rule = ({ tradeInItems, liveCartItems }) => {
  const valid = keepActiveReservationTradeIns(tradeInItems, liveCartItems);
  return issueIf(valid.length < tradeInItems.length, {
    toast: 'A reserva desta troca foi cancelada. A troca foi removida — refaça o pagamento.',
    correction: { kind: 'replaceTradeIns', tradeIns: valid }
  });
};

const incompleteTradeIn: Rule = ({ tradeInItems }) => {
  const incomplete = tradeInItems.find(isReservationTradeInIncomplete);
  return incomplete
    ? { toast: `Complete os dados da troca ${incomplete.model} antes de finalizar a venda.`, correction: { kind: 'backToCart' } }
    : null;
};

/** Em ordem: a primeira regra que falha decide a mensagem. */
const RULES: Rule[] = [
  ({ step }) => issueIf(step !== 3, { toast: 'Conclua as etapas antes de finalizar a venda.' }),
  ({ selectedSeller }) => issueIf(!selectedSeller, { fieldErrors: { seller: 'Selecione um vendedor.' }, toast: 'Selecione um vendedor.' }),
  ({ selectedStore }) => issueIf(!selectedStore, { fieldErrors: { store: 'Selecione uma loja.' }, toast: 'Selecione uma loja.' }),
  ({ selectedClient }) => issueIf(!selectedClient, { fieldErrors: { client: 'Selecione um cliente.' }, toast: 'Selecione um cliente.' }),
  ({ cartItems }) => issueIf(cartItems.length === 0, { fieldErrors: { product: 'Selecione um produto.' }, toast: 'Selecione ao menos um produto.' }),
  missingDeposit,
  staleDeposit,
  cancelledTradeIn,
  incompleteTradeIn,
  ({ negotiatedSubtotal }) => issueIf(negotiatedSubtotal <= 0, { fieldErrors: { pricing: 'Informe um valor negociado maior que zero.' } }),
  (state) => issueIf(
    state.clientOwedAmount > 0 && state.clientPaymentMode === 'immediate' && !state.clientPaymentAccount,
    { toast: 'Selecione a conta/cofre de origem do pagamento ao cliente.' }
  ),
  ({ hasPaymentPending }) => issueIf(hasPaymentPending, { fieldErrors: { payment: 'Existe pagamento pendente.' } }),
  ({ hasPaymentOverage }) => issueIf(hasPaymentOverage, {
    fieldErrors: { payment: 'Pagamento excede o total da venda. Ajuste ou remova pagamentos.' }
  })
];

/** Primeira pendência que impede finalizar a venda, ou null se pode finalizar. */
export const validateFinishSale = (state: FinishSaleState): FinishSaleIssue | null => {
  for (const rule of RULES) {
    const issue = rule(state);
    if (issue) return issue;
  }
  return null;
};

/** Mensagem de sucesso: diz como a loja acertou a diferença com o cliente, quando houve. */
export const finishSaleSuccessMessage = (clientOwedAmount: number, mode: ClientPaymentMode, method: string): string => {
  if (clientOwedAmount <= 0) return 'Venda registrada.';
  return mode === 'immediate'
    ? `Venda finalizada — R$ ${formatCurrency(clientOwedAmount)} pago ao cliente via ${method}.`
    : `Venda finalizada — R$ ${formatCurrency(clientOwedAmount)} adicionado às dívidas ativas.`;
};
