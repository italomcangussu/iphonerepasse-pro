export type FieldErrors = {
  store?: string;
  seller?: string;
  client?: string;
  product?: string;
  payment?: string;
  pricing?: string;
};

export type StepAdvanceState = {
  selectedStore: string;
  selectedSeller: string;
  selectedClient: string;
  cartCount: number;
};

/** Por que não dá para avançar: erros dos campos e a mensagem do aviso. */
export type ValidationIssue = {
  fieldErrors: FieldErrors;
  toast: string;
};

const toParticipants = ({ selectedStore, selectedSeller }: StepAdvanceState): ValidationIssue | null => {
  if (selectedStore && selectedSeller) return null;
  return {
    fieldErrors: {
      store: !selectedStore ? 'Selecione uma loja.' : undefined,
      seller: !selectedSeller ? 'Selecione um vendedor.' : undefined,
      client: undefined
    },
    toast: !selectedStore ? 'Selecione uma loja antes de avançar.' : 'Selecione um vendedor antes de avançar.'
  };
};

const paymentToast = (hasClient: boolean, hasCart: boolean): string => {
  if (!hasClient && !hasCart) return 'Selecione um cliente e adicione ao menos um aparelho ao carrinho.';
  if (!hasClient) return 'Selecione um cliente antes de avançar para o pagamento.';
  return 'Adicione ao menos um aparelho ao carrinho antes de avançar.';
};

const toPayment = ({ selectedClient, cartCount }: StepAdvanceState): ValidationIssue | null => {
  const hasClient = Boolean(selectedClient);
  const hasCart = cartCount > 0;
  if (hasClient && hasCart) return null;
  return {
    fieldErrors: {
      product: !hasCart ? 'Adicione ao menos um aparelho ao carrinho.' : undefined,
      client: !hasClient ? 'Selecione um cliente para continuar.' : undefined
    },
    toast: paymentToast(hasClient, hasCart)
  };
};

/** Etapa 2 exige loja e vendedor; etapa 3 exige cliente e carrinho. Voltar à etapa 1 é livre. */
export const validateStepAdvance = (nextStep: 1 | 2 | 3, state: StepAdvanceState): ValidationIssue | null => {
  if (nextStep === 2) return toParticipants(state);
  if (nextStep === 3) return toPayment(state);
  return null;
};
