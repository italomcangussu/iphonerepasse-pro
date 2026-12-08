export type FinishButtonState = {
  isFinishingSale: boolean;
  selectedSeller: string;
  selectedStore: string;
  selectedClient: string;
  cartCount: number;
  clientOwedAmount: number;
  clientPaymentMode: 'immediate' | 'payable_debt';
  clientPaymentAccount: string;
  hasPaymentPending: boolean;
  hasPaymentOverage: boolean;
};

type LabelRule = [(state: FinishButtonState) => boolean, string];

/** Em ordem: a primeira pendência encontrada vira o texto do botão. */
const LABEL_RULES: LabelRule[] = [
  [(state) => state.isFinishingSale, 'Finalizando...'],
  [(state) => !state.selectedSeller, 'Selecione um Vendedor'],
  [(state) => !state.selectedStore, 'Selecione uma Loja'],
  [(state) => !state.selectedClient, 'Selecione um Cliente'],
  [(state) => state.cartCount === 0, 'Adicione Produto ao Carrinho'],
  [
    (state) => state.clientOwedAmount > 0 && state.clientPaymentMode === 'immediate' && !state.clientPaymentAccount,
    'Selecione a conta de origem'
  ],
  [(state) => state.hasPaymentPending, 'Pagamento Pendente'],
  [(state) => state.hasPaymentOverage, 'Pagamento Excedente']
];

/** Texto do botão de finalizar: diz o que falta antes de a venda poder ser concluída. */
export const getFinishButtonLabel = (state: FinishButtonState): string =>
  LABEL_RULES.find(([applies]) => applies(state))?.[1] ?? 'Finalizar Venda';
