import type { FinancialAccount } from '../../../types';
import { ACCOUNT_BANK } from '../../../utils/financialAccounts';

export type BasicPaymentType = 'Pix' | 'Dinheiro';
export type CardBrand = 'visa_master' | 'outras';

export type BasicPaymentForm = { amount: string; account: FinancialAccount };
export type CardPaymentForm = {
  netAmount: string;
  account: FinancialAccount;
  brand: CardBrand;
  selectedInstallments: number;
};
export type DebitCardPaymentForm = { netAmount: string; account: FinancialAccount };
export type DebtPaymentForm = { dueDate: string; installmentsTotal: string; notes: string };

export type FormSetter<T> = (update: (prev: T) => T) => void;

export const emptyBasicPaymentForm = (): BasicPaymentForm => ({ amount: '', account: ACCOUNT_BANK });
export const emptyCardPaymentForm = (): CardPaymentForm => ({
  netAmount: '',
  account: ACCOUNT_BANK,
  brand: 'visa_master',
  selectedInstallments: 1
});
export const emptyDebitCardPaymentForm = (): DebitCardPaymentForm => ({ netAmount: '', account: ACCOUNT_BANK });
export const emptyDebtPaymentForm = (): DebtPaymentForm => ({ dueDate: '', installmentsTotal: '1', notes: '' });
