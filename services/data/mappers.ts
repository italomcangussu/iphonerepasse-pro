// Mapeadores puros: linha do banco (snake_case) → tipos do app (configurações,
// cadastros e financeiro; estoque/venda/reserva em stockMappers.ts). Sem React
// nem cliente de banco: o DataProvider e os módulos de ação os compartilham.
import type {
  BusinessProfile,
  Creditor,
  Customer,
  Debt,
  DebtPayment,
  DeviceCatalogItem,
  DeviceType,
  FinancialCategory,
  PartStockItem,
  PayableDebt,
  PayableDebtPayment,
  PayableDebtStatus,
  ReservationMessageSettings,
  Seller,
  SimulatorTradeInAdjustment,
  SimulatorTradeInValue,
  Transaction
} from '../../types';
import type { CostHistoryItem } from './dataContextTypes';
import { DEFAULT_RESERVATION_MESSAGE_TEMPLATE } from '../../lib/reservationMessage';
import { normalizeFinancialAccount } from '../../utils/financialAccounts';
import { normalizeBusinessHours, normalizeSpecialBusinessHours } from '../../utils/businessHours';

export const mergeSaleLinkedRows = <T extends { id: string; saleId?: string | null }>(
  currentRows: T[],
  saleId: string,
  incomingRows: T[]
) => {
  const incomingIds = new Set(incomingRows.map((row) => row.id));
  return [
    ...incomingRows,
    ...currentRows.filter((row) => row.saleId !== saleId && !incomingIds.has(row.id))
  ];
};

export const mapReservationMessageSettings = (row: any): ReservationMessageSettings => ({
  template: typeof row?.template === 'string' && row.template.trim()
    ? row.template
    : DEFAULT_RESERVATION_MESSAGE_TEMPLATE,
  sendByDefault: row?.send_by_default !== false
});

export const toNumber = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const toOptionalNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const mapProfile = (p: any, aiSettings?: any): BusinessProfile => ({
  storeId: aiSettings?.store_id,
  name: p.name,
  cnpj: p.cnpj,
  phone: p.phone,
  email: p.email,
  address: p.address,
  instagram: p.instagram,
  logoUrl: p.logo_url,
  primaryColor: p.primary_color,
  businessHours: normalizeBusinessHours(aiSettings?.business_hours),
  specialBusinessHours: normalizeSpecialBusinessHours(aiSettings?.special_business_hours),
});

export const mapSimulatorTradeInValue = (value: any): SimulatorTradeInValue => ({
  id: value.id,
  model: value.model || '',
  capacity: value.capacity || '',
  baseValue: toNumber(value.base_value),
  isActive: value.is_active !== false,
  createdAt: value.created_at,
  updatedAt: value.updated_at
});

export const mapSimulatorTradeInAdjustment = (adjustment: any): SimulatorTradeInAdjustment => ({
  id: adjustment.id,
  label: adjustment.label || '',
  model: adjustment.model || null,
  capacity: adjustment.capacity || null,
  amountDelta: toNumber(adjustment.amount_delta),
  isActive: adjustment.is_active !== false,
  createdAt: adjustment.created_at,
  updatedAt: adjustment.updated_at
});

export const mapCustomer = (c: any): Customer => ({
  id: c.id,
  name: c.name || '',
  cpf: c.cpf || '',
  phone: c.phone || '',
  alternativePhone: c.alternative_phone || '',
  email: c.email || '',
  birthDate: c.birth_date || '',
  purchases: Number(c.purchases || 0),
  totalSpent: Number(c.total_spent || 0)
});

export const mapSellers = (s: any[]): Seller[] => s.map(seller => ({
  id: seller.id,
  name: seller.name,
  email: seller.email || '',
  authUserId: seller.auth_user_id || '',
  storeId: seller.store_id || '',
  totalSales: Number(seller.total_sales || 0)
}));

export const mapCostHistory = (h: any): CostHistoryItem => ({
   id: h.id, model: h.model, description: h.description, amount: toNumber(h.amount), count: toNumber(h.count), lastUsed: h.last_used
});

export const mapDebt = (d: any): Debt => ({
  id: d.id,
  customerId: d.customer_id,
  saleId: d.sale_id || undefined,
  originalAmount: Number(d.original_amount || 0),
  remainingAmount: Number(d.remaining_amount || 0),
  status: d.status,
  dueDate: d.due_date || undefined,
  firstDueDate: d.first_due_date || d.due_date || undefined,
  installmentsTotal: Number(d.installments_total || 1),
  notes: d.notes || undefined,
  source: d.source,
  createdAt: d.created_at,
  updatedAt: d.updated_at,
  customBadge: d.custom_badge || undefined
});

export const mapDebtPayment = (p: any): DebtPayment => ({
  id: p.id,
  debtId: p.debt_id,
  amount: Number(p.amount || 0),
  paymentMethod: p.payment_method,
  account: normalizeFinancialAccount(p.account),
  paidAt: p.paid_at,
  notes: p.notes || undefined,
  createdAt: p.created_at
});

export const mapDeviceCatalogItem = (d: any): DeviceCatalogItem => ({
  id: d.id,
  type: d.type as DeviceType,
  model: d.model,
  color: d.color || ''
});

export const mapPartStockItem = (p: any): PartStockItem => ({
  id: p.id,
  name: p.name || '',
  quantity: Number(p.quantity || 0),
  unitCost: Number(p.unit_cost || 0),
  createdAt: p.created_at,
  updatedAt: p.updated_at
});

export const mapTransaction = (t: any): Transaction => ({
  id: t.id,
  type: t.type,
  category: t.category,
  amount: toNumber(t.amount),
  date: t.date,
  createdAt: t.created_at ?? t.date,
  description: t.description || '',
  account: normalizeFinancialAccount(t.account),
  saleId: t.sale_id ?? null,
  debtPaymentId: t.debt_payment_id ?? null,
  payableDebtPaymentId: t.payable_debt_payment_id ?? null,
  payableDebtId: t.payable_debt_id ?? null,
  debtId: t.debt_id ?? null,
  transferGroupId: t.transfer_group_id ?? null,
  payeeSellerId: t.payee_seller_id ?? null
});

export const mapFinancialCategory = (c: any): FinancialCategory => ({
  id: c.id,
  name: c.name,
  type: c.type as 'IN' | 'OUT',
  isDefault: c.is_default,
  createdAt: c.created_at
});

export const mapCreditor = (c: any): Creditor => ({
  id: c.id,
  name: c.name,
  document: c.document || undefined,
  documentType: c.document_type || undefined,
  phone: c.phone || undefined,
  email: c.email || undefined,
  notes: c.notes || undefined,
  createdAt: c.created_at,
  updatedAt: c.updated_at
});

export const mapPayableDebt = (d: any): PayableDebt => ({
  id: d.id,
  creditorId: d.creditor_id,
  creditorName: d.creditor_name || '',
  creditorDocument: d.creditor_document || undefined,
  creditorPhone: d.creditor_phone || undefined,
  originalAmount: Number(d.original_amount || 0),
  remainingAmount: Number(d.remaining_amount || 0),
  status: d.status as PayableDebtStatus,
  dueDate: d.due_date || undefined,
  firstDueDate: d.first_due_date || d.due_date || undefined,
  installmentsTotal: d.installments_total ? Number(d.installments_total) : undefined,
  notes: d.notes || undefined,
  source: d.source || 'manual',
  saleId: d.sale_id || null,
  entryAccount: d.entry_account || undefined,
  createdAt: d.created_at,
  updatedAt: d.updated_at
});

export const mapPayableDebtPayment = (p: any): PayableDebtPayment => ({
  id: p.id,
  payableDebtId: p.payable_debt_id,
  amount: Number(p.amount || 0),
  paymentMethod: p.payment_method,
  account: p.account,
  paidAt: p.paid_at,
  notes: p.notes || undefined,
  attachmentPath: p.attachment_path || undefined,
  attachmentMime: p.attachment_mime || undefined,
  attachmentName: p.attachment_name || undefined,
  attachmentSize: p.attachment_size ? Number(p.attachment_size) : undefined,
  createdAt: p.created_at
});
