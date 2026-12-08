import { describe, expect, it } from 'vitest';
import { validateStepAdvance, type StepAdvanceState } from './stepValidation';

const complete: StepAdvanceState = { selectedStore: 'store-1', selectedSeller: 'seller-1', selectedClient: 'client-1', cartCount: 1 };
const empty: StepAdvanceState = { selectedStore: '', selectedSeller: '', selectedClient: '', cartCount: 0 };

describe('validateStepAdvance', () => {
  it('always lets the operator go back to step 1', () => {
    expect(validateStepAdvance(1, empty)).toBeNull();
  });

  it('requires store and seller for step 2, naming the store first', () => {
    expect(validateStepAdvance(2, { ...empty, selectedClient: 'c', cartCount: 2 })).toEqual({
      fieldErrors: { store: 'Selecione uma loja.', seller: 'Selecione um vendedor.', client: undefined },
      toast: 'Selecione uma loja antes de avançar.'
    });
    expect(validateStepAdvance(2, { ...empty, selectedStore: 's' })).toEqual({
      fieldErrors: { store: undefined, seller: 'Selecione um vendedor.', client: undefined },
      toast: 'Selecione um vendedor antes de avançar.'
    });
    expect(validateStepAdvance(2, { ...empty, selectedStore: 's', selectedSeller: 'v' })).toBeNull();
  });

  it('requires client and cart for step 3, with a message for each gap', () => {
    expect(validateStepAdvance(3, empty)).toEqual({
      fieldErrors: { product: 'Adicione ao menos um aparelho ao carrinho.', client: 'Selecione um cliente para continuar.' },
      toast: 'Selecione um cliente e adicione ao menos um aparelho ao carrinho.'
    });
    expect(validateStepAdvance(3, { ...complete, selectedClient: '' })?.toast).toBe('Selecione um cliente antes de avançar para o pagamento.');
    expect(validateStepAdvance(3, { ...complete, cartCount: 0 })?.toast).toBe('Adicione ao menos um aparelho ao carrinho antes de avançar.');
  });

  it('does not re-check store and seller when going to step 3', () => {
    expect(validateStepAdvance(3, { ...empty, selectedClient: 'c', cartCount: 1 })).toBeNull();
  });
});
