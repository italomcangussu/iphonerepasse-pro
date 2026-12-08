// Regras puras da tela de Configurações (sem React nem Supabase).
import type { PermissionAction, PermissionState } from '../../lib/permissions';
import type { AccountUpdatePayload, ActivityLogRow } from '../../services/settingsApi';
import type { AppRole, Seller } from '../../types';
import { formatPhone } from '../../utils/inputMasks';

export const MIN_PASSWORD_LENGTH = 6;

// ── Permissões por função ────────────────────────────────────────────────────

/**
 * O que gravar ao marcar/desmarcar uma ação: esconder o módulo tira também
 * editar e excluir; tirar editar com excluir ligado tira os dois.
 */
export const buildPermissionPatch = (
  current: PermissionState,
  action: PermissionAction,
  checked: boolean
): Partial<PermissionState> => {
  if (action === 'visible' && !checked) return { visible: false, editable: false, deletable: false };
  if (action === 'editable' && !checked && current.deletable) return { editable: false, deletable: false };
  return { [action]: checked };
};

// ── Dispositivo ──────────────────────────────────────────────────────────────

export type BrowserPushPermission = NotificationPermission | 'unsupported';

const PUSH_PERMISSION_LABELS: Record<BrowserPushPermission, string> = {
  granted: 'Ativado',
  denied: 'Bloqueado',
  default: 'Não decidido',
  unsupported: 'Não suportado',
};

export const pushPermissionLabel = (state: BrowserPushPermission): string => PUSH_PERMISSION_LABELS[state];

// ── Última visita (atalho da central) ────────────────────────────────────────

export type VisitedItem = { path: string; label: string };

/** Lê o item salvo pelo Layout; ignora JSON inválido, incompleto ou a própria tela. */
export const parsePreviousVisitedItem = (raw: string | null): VisitedItem | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.path && parsed?.label && parsed.path !== '/settings') {
      return { path: parsed.path, label: parsed.label };
    }
  } catch {
    // JSON inválido: sem atalho.
  }
  return null;
};

// ── Auditoria ────────────────────────────────────────────────────────────────

export const LOG_CATEGORY_OPTIONS = ['all', 'vendas', 'financeiro', 'cancelamentos', 'estoque', 'navegacao', 'outros'] as const;
export type LogCategory = (typeof LOG_CATEGORY_OPTIONS)[number];

export const LOG_CATEGORY_LABELS: Record<LogCategory, string> = {
  all: 'Todos',
  vendas: 'Vendas',
  financeiro: 'Financeiro',
  cancelamentos: 'Cancelamentos',
  estoque: 'Estoque',
  navegacao: 'Navegacao',
  outros: 'Outros',
};

const LOG_CATEGORY_BADGES = new Map<string, string>([
  ['vendas', 'bg-emerald-100 text-emerald-700'],
  ['financeiro', 'bg-blue-100 text-blue-700'],
  ['cancelamentos', 'bg-rose-100 text-rose-700'],
  ['estoque', 'bg-amber-100 text-amber-700'],
  ['navegacao', 'bg-slate-100 text-slate-700'],
]);

export const logCategoryBadgeClass = (category: string): string =>
  LOG_CATEGORY_BADGES.get(category) ?? 'bg-gray-100 text-gray-700';

export const filterLogsByCategory = (logs: ActivityLogRow[], category: LogCategory): ActivityLogRow[] =>
  category === 'all' ? logs : logs.filter((entry) => entry.category === category);

// ── Conta própria ────────────────────────────────────────────────────────────

export type AccountDraft = { fullName: string; phone: string; email: string };

type AccountOwner = { email?: string | null; user_metadata?: Record<string, unknown> | null };

export const accountDraftFromUser = (user: AccountOwner | null | undefined): AccountDraft => ({
  fullName: (user?.user_metadata?.full_name as string) || (user?.user_metadata?.name as string) || '',
  phone: formatPhone((user?.user_metadata?.phone as string) || ''),
  email: user?.email || '',
});

/** Monta o update do Auth: mantém os metadados, troca nome/telefone e só manda o email se mudou. */
export const buildAccountUpdate = (
  user: AccountOwner,
  draft: AccountDraft
): { payload: AccountUpdatePayload; emailChanged: boolean } => {
  const nextName = draft.fullName.trim();
  const nextEmail = draft.email.trim();
  const emailChanged = nextEmail !== (user.email || '');
  const payload: AccountUpdatePayload = {
    data: { ...(user.user_metadata || {}), full_name: nextName, phone: draft.phone.trim(), name: nextName },
  };
  if (emailChanged) payload.email = nextEmail;
  return { payload, emailChanged };
};

/** Mensagem do primeiro problema da troca de senha, ou null quando pode enviar. */
export const validatePasswordChange = (password: string, confirmation: string): string | null => {
  if (!password || !confirmation) return 'Preencha a nova senha e a confirmacao.';
  if (password.length < MIN_PASSWORD_LENGTH) return 'A senha deve ter no minimo 6 caracteres.';
  if (password !== confirmation) return 'A confirmacao de senha nao confere.';
  return null;
};

// ── Usuários do app (admin) ──────────────────────────────────────────────────

export type CreateUserForm = {
  name: string;
  email: string;
  password: string;
  role: AppRole;
  storeId: string;
  sellerId: string;
};

export type EditUserForm = {
  userId: string;
  name: string;
  email: string;
  role: AppRole;
  storeId: string;
};

export const EMPTY_CREATE_USER_FORM: CreateUserForm = { name: '', email: '', password: '', role: 'seller', storeId: '', sellerId: '' };
export const EMPTY_EDIT_USER_FORM: EditUserForm = { userId: '', name: '', email: '', role: 'seller', storeId: '' };

export const validateNewUser = (form: CreateUserForm): string | null => {
  if (!form.name.trim()) return 'Informe o nome do usuario.';
  if (!form.email.trim()) return 'Informe o email de acesso.';
  if (form.password.length < MIN_PASSWORD_LENGTH) return 'A senha deve ter no minimo 6 caracteres.';
  return null;
};

/** Admin não fica preso a loja nem a vendedor; os demais levam o vínculo escolhido (vazio = nenhum). */
export const toProvisionPayload = (form: CreateUserForm) => ({
  name: form.name.trim(),
  email: form.email.trim(),
  password: form.password,
  role: form.role,
  storeId: form.role === 'admin' ? undefined : form.storeId || undefined,
  sellerId: form.role !== 'admin' ? form.sellerId || undefined : undefined,
});

/** Escolher um vendedor sem acesso preenche nome e loja só se ainda estiverem vazios. */
export const applySellerToNewUser = (form: CreateUserForm, sellers: Seller[], sellerId: string): CreateUserForm => {
  const next = { ...form, sellerId };
  const seller = sellerId ? sellers.find((item) => item.id === sellerId) : undefined;
  if (!seller) return next;
  return {
    ...next,
    name: form.name ? next.name : seller.name,
    storeId: seller.storeId && !form.storeId ? seller.storeId : next.storeId,
  };
};

export const sellersWithoutAccess = (sellers: Seller[]): Seller[] => sellers.filter((seller) => !seller.authUserId);

export const validateUserEdit = (form: EditUserForm): string | null => {
  if (!form.userId.trim()) return 'Usuario invalido para edicao.';
  if (!form.name.trim()) return 'Informe o nome do usuario.';
  if (!form.email.trim()) return 'Informe o email de acesso.';
  return null;
};

export const toUpdateUserPayload = (form: EditUserForm) => ({
  userId: form.userId.trim(),
  name: form.name.trim(),
  email: form.email.trim(),
  role: form.role,
  storeId: form.role === 'admin' ? undefined : form.storeId || undefined,
});

export const editFormFromUser = (
  entry: { user_id: string; display_name: string; email: string; app_role: AppRole },
  sellers: Seller[]
): EditUserForm => ({
  userId: entry.user_id,
  name: entry.display_name,
  email: entry.email,
  role: entry.app_role,
  storeId: sellers.find((item) => item.authUserId === entry.user_id)?.storeId || '',
});
