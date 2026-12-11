import { describe, expect, it } from 'vitest';
import {
  buildReservationDebtPayments,
  buildReservationDepositPayment,
  mapDepositPartsFromDb,
  normalizeTradeIn,
  reservationDepositTransactionIds,
  reservationRemainingAmount,
  resolveInputDepositParts,
} from './reservationDeposits';

describe('reservationDeposits', () => {
  it('reads saved deposit parts and falls back to the legacy single deposit', () => {
    expect(mapDepositPartsFromDb({
      deposit_parts: [{ amount: '500', method: 'Pix', transactionId: 'trx_1' }],
    })).toEqual([{ amount: 500, method: 'Pix', transactionId: 'trx_1', refundTransactionId: null }]);

    expect(mapDepositPartsFromDb({
      deposit_parts: [],
      deposit_amount: 200,
      deposit_payment_method: 'Dinheiro',
      deposit_transaction_id: 'trx_legacy',
    })).toEqual([{ amount: 200, method: 'Dinheiro', transactionId: 'trx_legacy', refundTransactionId: null }]);

    expect(mapDepositPartsFromDb({ deposit_amount: null })).toEqual([]);
  });

  it('accepts the old single-deposit input and drops empty parts', () => {
    expect(resolveInputDepositParts({ customerName: 'A', customerPhone: '1', depositAmount: 200, depositPaymentMethod: 'Pix' }))
      .toEqual([{ amount: 200, method: 'Pix' }]);
    expect(resolveInputDepositParts({
      customerName: 'A',
      customerPhone: '1',
      depositParts: [{ amount: 0, method: '' }, { amount: 300, method: ' Dinheiro ' }],
    })).toEqual([{ amount: 300, method: 'Dinheiro' }]);
  });

  it('requires a device description for a valued trade-in', () => {
    expect(normalizeTradeIn({ description: '', value: 0 })).toBeNull();
    expect(() => normalizeTradeIn({ description: '', value: 900 })).toThrow('Informe o aparelho da troca.');
    expect(normalizeTradeIn({ description: ' iPhone 11 ', value: 900 })).toEqual({ description: 'iPhone 11', value: 900 });
  });

  it('collects every finance transaction of the reservation deposits', () => {
    expect(reservationDepositTransactionIds({
      id: 'r', stockItemId: 's', customerName: 'A', customerPhone: '1', reservedAt: '', status: 'active', createdAt: '', updatedAt: '',
      depositTransactionId: 'trx_1',
      depositParts: [
        { amount: 500, method: 'Pix', transactionId: 'trx_1' },
        { amount: 300, method: 'Dinheiro', transactionId: 'trx_2', refundTransactionId: 'trx_3' },
      ],
    })).toEqual(['trx_1', 'trx_2', 'trx_3']);
  });

  it('subtracts deposits and trade-in from the price, never below zero', () => {
    const parts = [{ amount: 500, method: 'Pix' }, { amount: 300, method: 'Dinheiro' }];
    expect(reservationRemainingAmount(6700, parts, { description: 'iPhone 11', value: 1200 })).toBe(4700);
    expect(reservationRemainingAmount(500, parts, null)).toBe(0);
  });

  describe('formas do PDV no sinal', () => {
    const reservation = {
      id: 'res_1', stockItemId: 'stk_1', customerName: 'Bia', customerPhone: '88', reservedAt: '', status: 'active' as const,
      createdAt: '', updatedAt: '', depositAmount: 4200, depositPaymentMethod: 'Cartão', depositTransactionId: 'trx_card',
      depositParts: [
        { amount: 4000, method: 'Cartão', cardBrand: 'outras' as const, installments: 10, customerAmount: 4600, feeRate: 13.04, feeAmount: 600, transactionId: 'trx_card' },
        { amount: 200, method: 'Pix', transactionId: 'trx_pix' },
        { amount: 1000, method: 'Devedor', debtInstallments: 3, debtDueDate: '2027-01-10' },
      ],
    };

    it('o que falta pagar desconta só os sinais pagos (Devedor ainda é devido)', () => {
      expect(reservationRemainingAmount(6000, reservation.depositParts, null)).toBe(1800);
    });

    it('o PDV recebe o sinal pago com o acréscimo do cartão somado', () => {
      expect(buildReservationDepositPayment(reservation)).toEqual({
        type: 'Cartão', amount: 4200, account: 'Conta Bancária', source: 'reservation_deposit',
        reservationId: 'res_1', reservationDepositTransactionId: 'trx_card', customerAmount: 4800, feeAmount: 600,
      });
    });

    it('um único sinal em cartão leva bandeira e parcelas para o comprovante', () => {
      const single = { ...reservation, depositAmount: 4000, depositParts: [reservation.depositParts[0]] };
      expect(buildReservationDepositPayment(single)).toMatchObject({ installments: 10, cardBrand: 'outras', feeRate: 13.04, customerAmount: 4600 });
    });

    it('a parte em Devedor vira pagamento Devedor comum do PDV', () => {
      expect(buildReservationDebtPayments(reservation)).toEqual([
        { type: 'Devedor', amount: 1000, debtInstallments: 3, debtDueDate: '2027-01-10' },
      ]);
    });

    it('lê bandeira, parcelas e dados da dívida gravados', () => {
      expect(mapDepositPartsFromDb({ deposit_parts: [{ amount: 1000, method: 'Devedor', debtInstallments: 2, debtNotes: ' resto ' }] }))
        .toEqual([{ amount: 1000, method: 'Devedor', transactionId: null, refundTransactionId: null, debtInstallments: 2, debtNotes: 'resto' }]);
    });
  });
});
