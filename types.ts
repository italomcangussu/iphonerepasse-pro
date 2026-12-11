export enum DeviceType {
  IPHONE = 'iPhone',
  IPAD = 'iPad',
  MACBOOK = 'Macbook',
  WATCH = 'Apple Watch',
  ACCESSORY = 'Acessório'
}

export enum Condition {
  NEW = 'Novo',
  USED = 'Seminovo'
}

export enum StockStatus {
  AVAILABLE = 'Disponível',
  PREPARATION = 'Em Preparação',
  SOLD = 'Vendido',
  RESERVED = 'Reservado',
  IN_USE = 'Em Uso'
}

export enum WarrantyType {
  APPLE = 'Apple',
  STORE = 'Loja'
}

export interface BusinessProfile {
  storeId?: string;
  name: string;
  cnpj: string;
  phone: string;
  email: string;
  address: string;
  instagram: string;
  logoUrl?: string; // URL da imagem ou Base64
  primaryColor?: string; // Para customização futura
  businessHours?: BusinessHours;
  specialBusinessHours?: SpecialBusinessHours;
}

export type BusinessDayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type BusinessHours = Record<BusinessDayKey, {
  open: string;
  close: string;
}>;

export type SpecialBusinessHours = Record<string, {
  closed?: boolean;
  label?: string;
  open?: string;
  close?: string;
}>;

export interface Customer {
  id: string;
  name: string;
  cpf: string;
  phone: string;
  alternativePhone?: string;
  email: string;
  birthDate?: string;
  purchases: number;
  totalSpent: number;
}

export interface StoreLocation {
  id: string;
  name: string;
  city: string;
}

export interface DeviceCatalogItem {
  id: string;
  type: DeviceType;
  model: string;
  color?: string;
}

export interface StockItem {
  id: string;
  type: DeviceType;
  model: string;
  color: string;
  hasBox?: boolean;
  capacity: string;
  ram?: string;
  imei: string; // IMEI ou Serial (campo unico de identificacao)
  condition: Condition;
  status: StockStatus;
  batteryHealth?: number; // 0-100
  storeId: string;
  purchasePrice: number;
  sellPrice: number;
  originalSellPrice?: number;
  maxDiscount: number;
  warrantyType: WarrantyType;
  warrantyEnd?: string; // Date string
  warrantyExpiresAt?: string | null; // Snapshot used in sale receipts/history.
  origin?: string;
  notes?: string;
  observations?: string;
  costs: CostItem[];
  photos: string[];
  /** URLs públicas dos vídeos do aparelho (bucket `device-videos`). */
  videos?: string[];
  entryDate: string;
  simType?: 'Physical' | 'Virtual' | 'Both' | 'None';
  reservation?: StockReservation | null;
}

export type StockReservationStatus = 'active' | 'released' | 'sold';

/** Um sinal da reserva: cada forma de pagamento entra na sua conta. */
/**
 * Um sinal da reserva. `amount` é o que abate do preço (no cartão, o líquido da loja).
 * `method` usa os tipos do PDV (`PaymentMethod['type']`) e o legado 'Outro'.
 * 'Devedor' não entra no caixa: vira dívida na venda pelo PDV.
 */
export interface ReservationDepositPart {
  amount: number;
  method: string;
  transactionId?: string | null;
  refundTransactionId?: string | null;
  cardBrand?: CardBrand;
  installments?: number;
  customerAmount?: number;
  feeRate?: number;
  feeAmount?: number;
  debtDueDate?: string;
  debtInstallments?: number;
  debtNotes?: string;
}

export interface ReservationTradeInAdjustment {
  label: string;
  amount: number;
}

/** Um aparelho do pré-trade-in, com o valor final combinado. */
export interface ReservationTradeInItem {
  model: string;
  capacity?: string;
  color?: string;
  value: number;
  adjustments?: ReservationTradeInAdjustment[];
}

/**
 * Pré-trade-in da reserva: não é estoque nem lançamento até a venda no PDV.
 * `description` e `value` são o resumo; reservas antigas não têm `items`.
 */
export interface ReservationTradeIn {
  description: string;
  value: number;
  items?: ReservationTradeInItem[];
}

export interface StockReservation {
  id: string;
  stockItemId: string;
  customerName: string;
  customerPhone: string;
  reservedAt: string;
  expiresAt?: string | null;
  depositAmount?: number | null;
  depositPaymentMethod?: string | null;
  depositParts?: ReservationDepositPart[];
  tradeIn?: ReservationTradeIn | null;
  depositTransactionId?: string | null;
  depositRefundTransactionId?: string | null;
  depositRefundedAt?: string | null;
  depositRetainedAt?: string | null;
  soldSaleId?: string | null;
  notes?: string | null;
  sellerId?: string | null;
  sellerName?: string | null;
  createdBy?: string | null;
  status: StockReservationStatus;
  releasedAt?: string | null;
  soldAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockReservationInput {
  customerName: string;
  customerPhone: string;
  expiresAt?: string | null;
  depositAmount?: number | null;
  depositPaymentMethod?: string | null;
  /** Vários sinais; quando presente, substitui depositAmount/depositPaymentMethod. */
  depositParts?: ReservationDepositPart[];
  tradeIn?: ReservationTradeIn | null;
  notes?: string | null;
  sellerId?: string | null;
  sellerName?: string | null;
}

export interface CostItem {
  id: string;
  description: string;
  amount: number;
  date: string;
}

export interface PartStockItem {
  id: string;
  name: string;
  quantity: number;
  unitCost: number;
  createdAt: string;
  updatedAt: string;
}

export interface Sale {
  id: string;
  saleNumber?: number; // Número sequencial e estável da venda (#1, #2, ...) para controle
  customerId: string;
  crmLeadId?: string | null;
  sellerId: string;
  items: StockItem[];
  tradeIn?: StockItem; // Aparelho de entrada
  tradeIns?: SaleTradeInItem[]; // 1..N aparelhos de entrada (snapshot do momento da venda)
  tradeInValue: number;
  discount: number;
  discountType?: 'amount' | 'percent' | null;
  discountPercent?: number | null;
  originalSubtotal?: number;
  negotiatedSubtotal?: number;
  total: number;
  paymentMethods: PaymentMethod[];
  date: string;
  warrantyExpiresAt: string | null;
  storeId?: string;
  commission?: number; // Comissão do vendedor — gera despesa na Conta Bancária ao salvar a venda
  notes?: string;
  observations?: string;
  // Trade-in superior: loja paga diferença ao cliente
  clientPaymentAmount?: number | null;
  clientPaymentMode?: 'immediate' | 'payable_debt' | null;
  clientPaymentAccount?: string | null;
  clientPaymentMethod?: string | null;
  clientPaymentNotes?: string | null;
  clientPaymentDueDate?: string | null;
}

export interface SaleTradeInItem {
  id: string;
  saleId?: string;
  stockItemId?: string;
  model: string;
  capacity?: string;
  color?: string;
  imei?: string;
  condition?: string;
  receivedValue: number;
  stockSnapshot?: StockItem;
}

export type FinancialAccount = 'Conta Bancária' | 'Cofre' | 'Devedores';

export type PaymentSource = 'pdv' | 'reservation_deposit';

/** `link` = link de pagamento: cartão de crédito cobrado à distância, com tabela de taxas própria (até 12x). */
export type CardBrand = 'visa_master' | 'outras' | 'link';

export interface PaymentMethod {
  type: 'Pix' | 'Dinheiro' | 'Cartão' | 'Cartão Débito' | 'Devedor';
  amount: number;
  account?: FinancialAccount;
  source?: PaymentSource;
  reservationId?: string;
  reservationDepositTransactionId?: string;
  installments?: number;
  cardBrand?: CardBrand;
  customerAmount?: number;
  feeRate?: number;
  feeAmount?: number;
  debtDueDate?: string;
  debtInstallments?: number;
  debtNotes?: string;
}

export interface ReservationMessageSettings {
  /** Template com os marcadores `{{cliente}}`, `{{sinal}}`… (ver lib/reservationMessage.ts). */
  template: string;
  /** Marca o checkbox "enviar mensagem" por padrão ao abrir o modal de reserva. */
  sendByDefault: boolean;
}

export interface CardFeeSettings {
  visaMasterRates: number[];
  otherRates: number[];
  /** Taxas do link de pagamento, de 1x a 12x. */
  linkRates: number[];
  debitRate: number;
}

export interface SimulatorTradeInValue {
  id: string;
  model: string;
  capacity: string;
  baseValue: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SimulatorTradeInAdjustment {
  id: string;
  label: string;
  model?: string | null;
  capacity?: string | null;
  amountDelta: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DebtStatus = 'Aberta' | 'Parcial' | 'Quitada';
export type DebtSource = 'manual' | 'pdv' | 'import_anexo';

export interface Debt {
  id: string;
  customerId: string;
  saleId?: string;
  originalAmount: number;
  remainingAmount: number;
  status: DebtStatus;
  dueDate?: string;
  firstDueDate?: string;
  installmentsTotal?: number;
  notes?: string;
  source: DebtSource;
  createdAt: string;
  updatedAt: string;
  customBadge?: string;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amount: number;
  paymentMethod: 'Pix' | 'Dinheiro' | 'Cartão' | 'Cartão Débito';
  account: FinancialAccount;
  paidAt: string;
  notes?: string;
  createdAt: string;
}

export interface Seller {
  id: string;
  name: string;
  email: string;
  authUserId: string;
  storeId: string;
  totalSales: number;
}

export type AppRole = 'admin' | 'manager' | 'seller';

export interface UxEvent {
  name: string;
  screen: string;
  role?: AppRole;
  metadata?: Record<string, string | number | boolean>;
  ts: string;
}

export interface FinancialCategory {
  id: string;
  name: string;
  type: 'IN' | 'OUT';
  isDefault: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: 'IN' | 'OUT';
  category: string;
  amount: number;
  date: string;
  /** Horário real de inserção do lançamento; usado para desempate cronológico. */
  createdAt?: string | null;
  description: string;
  account: FinancialAccount;
  saleId?: string | null;
  debtPaymentId?: string | null;
  payableDebtPaymentId?: string | null;
  payableDebtId?: string | null;
  /** Saída lançada ao cadastrar um devedor avulso (debts.entry_account). */
  debtId?: string | null;
  transferGroupId?: string | null;
  /** Funcionário pago num lançamento de pessoal (salário ou serviço semanal). */
  payeeSellerId?: string | null;
}

export interface Creditor {
  id: string;
  name: string;
  document?: string;
  documentType?: 'CPF' | 'CNPJ';
  phone?: string;
  email?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PayableDebtStatus = 'Aberta' | 'Parcial' | 'Quitada';
export type PayableDebtSource = 'manual' | 'import_anexo' | 'pdv';

export interface PayableDebt {
  id: string;
  creditorId: string;
  creditorName: string;
  creditorDocument?: string;
  creditorPhone?: string;
  originalAmount: number;
  remainingAmount: number;
  status: PayableDebtStatus;
  dueDate?: string;
  firstDueDate?: string;
  installmentsTotal?: number;
  notes?: string;
  source: PayableDebtSource;
  saleId?: string | null;
  entryAccount?: 'Conta Bancária' | 'Cofre';
  createdAt: string;
  updatedAt: string;
}

export interface PayableDebtPayment {
  id: string;
  payableDebtId: string;
  amount: number;
  paymentMethod: 'Pix' | 'Dinheiro' | 'Cartão' | 'Cartão Débito';
  account: 'Conta Bancária' | 'Cofre';
  paidAt: string;
  notes?: string;
  attachmentPath?: string;
  attachmentMime?: string;
  attachmentName?: string;
  attachmentSize?: number;
  createdAt: string;
}

export interface PublicWarrantyItem {
  model: string;
  capacity: string;
  color: string;
  condition: string;
  imeiMasked: string;
  warrantyExpiresAt?: string | null;
}

export interface PublicWarrantyView {
  certificateId: string;
  saleDate: string;
  warrantyExpiresAt: string;
  status: 'active' | 'expired';
  customerName: string;
  storeName: string;
  items: PublicWarrantyItem[];
}

export interface PublicWarrantyLookupView {
  mode: 'cpf';
  customerName: string;
  cpfMasked: string;
  warranties: PublicWarrantyView[];
}

export type CRMProvider = 'uazapi' | 'instagram_official';
export type CRMAIEntryMode = 'inherit' | 'force_ai' | 'force_human';

export interface CRMChannel {
  id: string;
  storeId: string;
  name: string;
  provider: CRMProvider;
  isActive: boolean;
  isAdminConsole?: boolean;
  useForManual: boolean;
  useForAutomation: boolean;
  phoneNumber: string;
  apiEndpoint?: string;
  apiKey?: string;
  uazSubdomain?: string;
  uazInstanceToken?: string;
  uazAdminToken?: string;
  uazInstanceName?: string;
  uazWebhookId?: string | null;
  uazConnectionStatus?: 'unknown' | 'connecting' | 'connected' | 'disconnected' | 'error';
  uazLastStatus?: Record<string, unknown> | null;
  uazLastStatusAt?: string | null;
  webhookSecret?: string;
  aiResumeWebhookUrl?: string | null;
  aiEntryMode?: CRMAIEntryMode;
  inboundFunnelId?: string | null;
  inboundFunnelStage?: string | null;
  instagramVerifyToken?: string | null;
  instagramIgUserId?: string | null;
  instagramUsername?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// Live connection snapshot returned by crm-uaz-instance-admin (connect/status/
// disconnect). Ephemeral — the QR/pair code are only valid while pairing and
// are never persisted.
export interface UazInstanceSnapshot {
  status: 'unknown' | 'connecting' | 'connected' | 'disconnected' | 'error';
  connected: boolean;
  loggedIn: boolean;
  qrCode: string | null;
  pairCode: string | null;
  profileName: string | null;
  profilePicUrl: string | null;
  connectedNumber: string | null;
  instanceName: string | null;
}

export interface CRMLead {
  id: string;
  storeId: string;
  sourceChannelId?: string | null;
  name?: string | null;
  phone: string;
  email?: string | null;
  funnelId?: string | null;
  funnelStage?: string | null;
  intent?: string | null;
  isCustomer: boolean;
  customerId?: string | null;
  purchaseCount: number;
  lastPurchaseAt?: string | null;
  lastOrderId?: string | null;
  lastOrderAt?: string | null;
  lastOrderValue?: number | null;
  lastOrderSummary?: string | null;
  lifetimeValue?: number | null;
  lastInteractionAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
