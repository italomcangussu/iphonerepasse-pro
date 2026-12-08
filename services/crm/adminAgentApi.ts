// Acesso a dados do Assistente Financeiro (allowlist de números e auditoria). A tela usa só este módulo.
import { supabase } from '../supabase';
import { assertNoError } from '../../utils/supabase';

export interface AdminNumberRow {
  id: string;
  phone: string;
  user_id: string;
  label: string | null;
  is_active: boolean;
  created_at: string;
}

export interface AdminOption {
  authUserId: string;
  name: string;
  email: string;
}

export interface AuditRow {
  id: string;
  phone: string | null;
  action: string;
  status: string;
  error: string | null;
  created_at: string;
}

type SellerRow = { name: string; email: string; auth_user_id: string };

/** Administradores = vendedores cujo usuário tem perfil `admin`. */
export const pickAdminSellers = (adminProfiles: { id: string }[], sellers: SellerRow[]): AdminOption[] => {
  const adminIds = new Set(adminProfiles.map((p) => p.id));
  return sellers
    .filter((s) => adminIds.has(s.auth_user_id))
    .map((s) => ({ authUserId: s.auth_user_id, name: s.name, email: s.email }));
};

export type AdminAgentOverview = {
  numbers: () => AdminNumberRow[];
  admins: () => AdminOption[];
  audit: () => AuditRow[];
};

/**
 * Busca as quatro fontes em paralelo. Cada parte é lida sob demanda e lança o próprio erro,
 * para a tela mostrar o que já leu mesmo quando uma parte seguinte falha.
 */
export const fetchAdminAgentOverview = async (): Promise<AdminAgentOverview> => {
  const [numbersRes, profilesRes, sellersRes, auditRes] = await Promise.all([
    supabase.from('admin_agent_numbers').select('id, phone, user_id, label, is_active, created_at').order('created_at', { ascending: false }),
    supabase.from('user_profiles').select('id, role').eq('role', 'admin'),
    supabase.from('sellers').select('name, email, auth_user_id'),
    supabase.from('admin_agent_audit_log').select('id, phone, action, status, error, created_at').order('created_at', { ascending: false }).limit(15),
  ]);
  return {
    numbers: () => (assertNoError(numbersRes) as AdminNumberRow[]) || [],
    admins: () => pickAdminSellers(
      (assertNoError(profilesRes) as { id: string }[]) || [],
      (assertNoError(sellersRes) as SellerRow[]) || [],
    ),
    audit: () => (assertNoError(auditRes) as AuditRow[]) || [],
  };
};

export type AdminNumberInsertError = { code?: string; message: string };

/** Autoriza um número; devolve o erro do banco (ex.: 23505 = telefone repetido) em vez de lançar. */
export const insertAdminAgentNumber = async (input: {
  phone: string;
  userId: string;
  label: string | null;
}): Promise<AdminNumberInsertError | null> => {
  const { error } = await supabase.from('admin_agent_numbers').insert({
    phone: input.phone,
    user_id: input.userId,
    label: input.label,
    is_active: true,
  });
  return error;
};

export const setAdminAgentNumberActive = async (id: string, isActive: boolean): Promise<void> => {
  assertNoError(
    await supabase.from('admin_agent_numbers')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('id', id),
  );
};

export const deleteAdminAgentNumber = async (id: string): Promise<void> => {
  assertNoError(await supabase.from('admin_agent_numbers').delete().eq('id', id));
};
