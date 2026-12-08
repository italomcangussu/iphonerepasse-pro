import { describe, expect, it } from 'vitest';
import { getFinishButtonLabel, type FinishButtonState } from './finishButtonLabel';

const ready: FinishButtonState = {
  isFinishingSale: false,
  selectedSeller: 'seller-1',
  selectedStore: 'store-1',
  selectedClient: 'client-1',
  cartCount: 1,
  clientOwedAmount: 0,
  clientPaymentMode: 'immediate',
  clientPaymentAccount: 'Conta Bancária',
  hasPaymentPending: false,
  hasPaymentOverage: false
};

describe('getFinishButtonLabel', () => {
  it('invites to finish when nothing is missing', () => {
    expect(getFinishButtonLabel(ready)).toBe('Finalizar Venda');
  });

  it('shows progress while the sale is being saved, above any pending item', () => {
    expect(getFinishButtonLabel({ ...ready, isFinishingSale: true, selectedSeller: '' })).toBe('Finalizando...');
  });

  it('reports the first missing step in order: seller, store, client, cart', () => {
    const missingAll = { ...ready, selectedSeller: '', selectedStore: '', selectedClient: '', cartCount: 0 };
    expect(getFinishButtonLabel(missingAll)).toBe('Selecione um Vendedor');
    expect(getFinishButtonLabel({ ...missingAll, selectedSeller: 's' })).toBe('Selecione uma Loja');
    expect(getFinishButtonLabel({ ...missingAll, selectedSeller: 's', selectedStore: 'l' })).toBe('Selecione um Cliente');
    expect(getFinishButtonLabel({ ...ready, cartCount: 0 })).toBe('Adicione Produto ao Carrinho');
  });

  it('asks for the source account only when the store pays the client now', () => {
    const owed = { ...ready, clientOwedAmount: 100, clientPaymentAccount: '' };
    expect(getFinishButtonLabel(owed)).toBe('Selecione a conta de origem');
    expect(getFinishButtonLabel({ ...owed, clientPaymentMode: 'payable_debt' })).toBe('Finalizar Venda');
  });

  it('reports pending before overage', () => {
    expect(getFinishButtonLabel({ ...ready, hasPaymentPending: true, hasPaymentOverage: true })).toBe('Pagamento Pendente');
    expect(getFinishButtonLabel({ ...ready, hasPaymentOverage: true })).toBe('Pagamento Excedente');
  });
});
