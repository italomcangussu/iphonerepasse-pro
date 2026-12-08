// Ações de contas a pagar: credores, dívidas a pagar e seus pagamentos. Os
// lançamentos financeiros nascem nos triggers do banco; aqui só recarregamos
// as transações quando o usuário pode vê-las.
import type { Creditor, PayableDebt, PayableDebtPayment, Transaction } from '../../../types';
import type { FinanceAccess } from '../../../lib/permissions';
import type { AddPayableDebtInput, AddPayableDebtPaymentInput, UpdatePayableDebtInput } from '../dataContextTypes';
import { newId } from '../../../utils/id';
import { fetchAllTransactions } from '../dataLoaders';
import { mapCreditor, mapPayableDebt, mapPayableDebtPayment, mapTransaction } from '../mappers';
import type { DataClient, LogDataEvent, StateSetter } from './types';

export interface PayablesActionsDeps {
  client: DataClient;
  financeAccess: FinanceAccess;
  creditors: Creditor[];
  payableDebts: PayableDebt[];
  payableDebtPayments: PayableDebtPayment[];
  setCreditors: StateSetter<Creditor[]>;
  setPayableDebts: StateSetter<PayableDebt[]>;
  setPayableDebtPayments: StateSetter<PayableDebtPayment[]>;
  setTransactions: StateSetter<Transaction[]>;
  invalidatePendingFetches: () => void;
  logDataEvent: LogDataEvent;
}

type CreditorUpdates = Partial<Omit<Creditor, 'id' | 'createdAt' | 'updatedAt'>>;

/** Optional creditor fields and their columns: an empty value is stored as null. */
const CREDITOR_OPTIONAL_COLUMNS = {
  document: 'document',
  documentType: 'document_type',
  phone: 'phone',
  email: 'email',
  notes: 'notes',
} as const;

/** The row update for the fields present in `updates` (name trimmed). */
const creditorUpdateRow = (updates: CreditorUpdates): Record<string, string | null> => {
  const row: Record<string, string | null> = {};
  if (updates.name !== undefined) row.name = updates.name.trim();
  for (const [field, column] of Object.entries(CREDITOR_OPTIONAL_COLUMNS)) {
    const value = updates[field as keyof typeof CREDITOR_OPTIONAL_COLUMNS];
    if (value !== undefined) row[column] = value || null;
  }
  return row;
};

export const createPayablesActions = ({
  client,
  financeAccess,
  creditors,
  payableDebts,
  payableDebtPayments,
  setCreditors,
  setPayableDebts,
  setPayableDebtPayments,
  setTransactions,
  invalidatePendingFetches,
  logDataEvent
}: PayablesActionsDeps) => {
  const addCreditor = async (input: Omit<Creditor, 'id' | 'createdAt' | 'updatedAt'>): Promise<Creditor> => {
    const { data, error } = await client
      .from('creditors')
      .insert({
        id: newId('cred'),
        name: input.name.trim(),
        document: input.document || null,
        document_type: input.documentType || null,
        phone: input.phone || null,
        email: input.email || null,
        notes: input.notes || null
      })
      .select('*')
      .single();
    if (error) throw error;
    const mapped = mapCreditor(data);
    setCreditors((prev) => [...prev, mapped].sort((a, b) => a.name.localeCompare(b.name)));
    return mapped;
  };

  const updateCreditor = async (id: string, updates: CreditorUpdates): Promise<void> => {
    const payload = creditorUpdateRow(updates);
    const { error } = await client.from('creditors').update(payload).eq('id', id);
    if (error) throw error;
    const localUpdates = updates.name !== undefined ? { ...updates, name: payload.name } : updates;
    setCreditors((prev) => prev.map((c) => (c.id === id ? { ...c, ...localUpdates } : c)));
  };

  const removeCreditor = async (id: string): Promise<void> => {
    const linked = payableDebts.some((d) => d.creditorId === id && d.status !== 'Quitada');
    if (linked) throw new Error('Credor possui dívidas em aberto. Quite as dívidas antes de excluir.');
    const { error } = await client.from('creditors').delete().eq('id', id);
    if (error) throw error;
    setCreditors((prev) => prev.filter((c) => c.id !== id));
  };

  const addPayableDebt = async (input: AddPayableDebtInput): Promise<PayableDebt> => {
    if (!input.amount || input.amount <= 0) throw new Error('Informe um valor de dívida maior que zero.');
    if (!input.account) throw new Error('Selecione a conta que receberá o valor da dívida.');
    const creditor = creditors.find((c) => c.id === input.creditorId);
    if (!creditor) throw new Error('Credor não encontrado.');
    const installmentsTotal = input.installmentsTotal ? Math.max(1, Math.floor(input.installmentsTotal)) : null;
    const firstDueDate = input.firstDueDate || input.dueDate || null;
    const { data, error } = await client
      .from('payable_debts')
      .insert({
        id: newId('pdbt'),
        creditor_id: creditor.id,
        creditor_name: creditor.name,
        creditor_document: creditor.document || null,
        creditor_phone: creditor.phone || null,
        original_amount: input.amount,
        remaining_amount: input.amount,
        status: 'Aberta',
        due_date: firstDueDate,
        first_due_date: firstDueDate,
        installments_total: installmentsTotal,
        notes: input.notes || null,
        source: 'manual',
        entry_account: input.account
      })
      .select('*')
      .single();
    if (error) throw error;
    const mapped = mapPayableDebt(data);
    setPayableDebts((prev) => [mapped, ...prev]);
    if (financeAccess.transactions) {
      const { data: refreshedTransactions } = await fetchAllTransactions(client);
      if (refreshedTransactions) setTransactions(refreshedTransactions.map(mapTransaction));
    }
    logDataEvent('payable_debt_created', 'PayableDebts', { amount: input.amount, account: input.account });
    return mapped;
  };

  const updatePayableDebt = async (id: string, updates: UpdatePayableDebtInput): Promise<void> => {
    const current = payableDebts.find((d) => d.id === id);
    if (!current) throw new Error('Dívida não encontrada.');
    const payload: any = {};
    if (updates.amount !== undefined) {
      const numAmount = Number(updates.amount);
      if (!Number.isFinite(numAmount) || numAmount <= 0) throw new Error('Informe um valor válido.');
      const paidSoFar = current.originalAmount - current.remainingAmount;
      if (numAmount < paidSoFar) throw new Error('O valor não pode ser menor que o total já pago.');
      payload.original_amount = numAmount;
      if (Math.abs(current.originalAmount - current.remainingAmount) < 0.00001) {
        payload.remaining_amount = numAmount;
      }
    }
    const firstDueDate = updates.firstDueDate ?? updates.dueDate;
    if (firstDueDate !== undefined) {
      payload.first_due_date = firstDueDate || null;
      payload.due_date = firstDueDate || null;
    }
    if (updates.installmentsTotal !== undefined) {
      payload.installments_total = updates.installmentsTotal ? Math.max(1, Math.floor(updates.installmentsTotal)) : null;
    }
    if (updates.notes !== undefined) payload.notes = updates.notes || null;
    if (Object.keys(payload).length === 0) return;
    const { data, error } = await client.from('payable_debts').update(payload).eq('id', id).select('*').single();
    if (error) throw error;
    setPayableDebts((prev) => prev.map((d) => (d.id === id ? mapPayableDebt(data) : d)));
    // O trigger trg_payable_debts_after_update sincroniza o lançamento de
    // entrada quando o valor muda; recarrega as transações para refletir na UI.
    if (financeAccess.transactions && payload.original_amount !== undefined) {
      const { data: refreshedTransactions } = await fetchAllTransactions(client);
      if (refreshedTransactions) setTransactions(refreshedTransactions.map(mapTransaction));
    }
    logDataEvent('payable_debt_updated', 'PayableDebts', { debtId: id });
  };

  const removePayableDebt = async (id: string): Promise<void> => {
    const payments = payableDebtPayments.filter((p) => p.payableDebtId === id);
    if (payments.length > 0) throw new Error('Estorne todos os pagamentos antes de excluir a dívida.');
    const { error } = await client.from('payable_debts').delete().eq('id', id);
    if (error) throw error;
    setPayableDebts((prev) => prev.filter((d) => d.id !== id));
    // Remove a transação de entrada vinculada (deletada no DB pelo trigger)
    setTransactions((prev) => prev.filter((t) => t.payableDebtId !== id));
    logDataEvent('payable_debt_deleted', 'PayableDebts', { debtId: id });
  };

  const addPayableDebtPayment = async (input: AddPayableDebtPaymentInput): Promise<void> => {
    if (!input.amount || input.amount <= 0) throw new Error('Informe um valor maior que zero.');
    const { data: paymentData, error: paymentError } = await client
      .from('payable_debt_payments')
      .insert({
        id: newId('pdpm'),
        payable_debt_id: input.payableDebtId,
        amount: input.amount,
        payment_method: input.paymentMethod,
        account: input.account,
        paid_at: input.paidAt || new Date().toISOString(),
        notes: input.notes || null,
        attachment_path: input.attachmentPath || null,
        attachment_mime: input.attachmentMime || null,
        attachment_name: input.attachmentName || null,
        attachment_size: input.attachmentSize || null
      })
      .select('*')
      .single();
    if (paymentError) throw paymentError;
    invalidatePendingFetches();
    const mappedPayment = mapPayableDebtPayment(paymentData);
    setPayableDebtPayments((prev) => [mappedPayment, ...prev]);

    const { data: updatedDebt, error: debtError } = await client
      .from('payable_debts')
      .select('*')
      .eq('id', input.payableDebtId)
      .single();
    if (debtError) throw debtError;
    setPayableDebts((prev) => prev.map((d) => (d.id === input.payableDebtId ? mapPayableDebt(updatedDebt) : d)));

    if (financeAccess.transactions) {
      const { data: refreshedTransactions } = await fetchAllTransactions(client);
      if (refreshedTransactions) setTransactions(refreshedTransactions.map(mapTransaction));
    }
    logDataEvent('payable_debt_payment_registered', 'PayableDebts', {
      amount: input.amount,
      account: input.account,
      isFullSettlement: updatedDebt?.remaining_amount <= 0 ? true : false
    });
  };

  const revertPayableDebtPayment = async (paymentId: string): Promise<void> => {
    const existing = payableDebtPayments.find((p) => p.id === paymentId);
    const { error } = await client.from('payable_debt_payments').delete().eq('id', paymentId);
    if (error) throw error;
    setPayableDebtPayments((prev) => prev.filter((p) => p.id !== paymentId));
    setTransactions((prev) => prev.filter((t) => t.payableDebtPaymentId !== paymentId));
    if (existing?.payableDebtId) {
      const { data: refreshedDebt } = await client
        .from('payable_debts')
        .select('*')
        .eq('id', existing.payableDebtId)
        .maybeSingle();
      if (refreshedDebt) setPayableDebts((prev) => prev.map((d) => (d.id === existing.payableDebtId ? mapPayableDebt(refreshedDebt) : d)));
      logDataEvent('payable_debt_payment_reverted', 'PayableDebts', { debtId: existing.payableDebtId, amount: existing.amount });
    }
  };

  return {
    addCreditor,
    updateCreditor,
    removeCreditor,
    addPayableDebt,
    updatePayableDebt,
    removePayableDebt,
    addPayableDebtPayment,
    revertPayableDebtPayment
  };
};
