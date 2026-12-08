import { supabase } from './supabase';
import { assertNoError } from '../utils/supabase';
import type { AppRole } from '../types';

// Acesso a dados da tela de Configurações: as mesmas consultas que a tela fazia
// direto no Supabase, agora num só lugar e tipadas.

export type UserAccessRoleRow = {
  user_id: string;
  app_role: AppRole;
  display_name: string;
  email: string;
  created_at: string;
};

export type ActivityLogRow = {
  id: number;
  user_id: string;
  user_email: string | null;
  app_role: AppRole;
  category: string;
  action: string;
  screen: string | null;
  metadata: Record<string, string | number | boolean> | null;
  occurred_at: string;
};

export type AccountUpdatePayload = {
  email?: string;
  data: Record<string, unknown>;
};

export type AccountDeletionResponse = {
  ok: boolean;
  scheduled_delete_at?: string;
  message?: string;
};

const ACTIVITY_LOG_LIMIT = 300;

export const fetchAccessUsers = async (): Promise<UserAccessRoleRow[]> => {
  const data = assertNoError(await supabase
    .from('user_access_roles')
    .select('user_id, app_role, display_name, email, created_at')
    .order('created_at', { ascending: false }));
  return (data || []) as UserAccessRoleRow[];
};

export const fetchUserActivityLogs = async (userId: string): Promise<ActivityLogRow[]> => {
  const data = assertNoError(await supabase
    .from('app_user_activity_logs')
    .select('id, user_id, user_email, app_role, category, action, screen, metadata, occurred_at')
    .eq('user_id', userId)
    .order('occurred_at', { ascending: false })
    .limit(ACTIVITY_LOG_LIMIT));
  return (data || []) as ActivityLogRow[];
};

export const updateOwnAccount = async (payload: AccountUpdatePayload): Promise<void> => {
  assertNoError(await supabase.auth.updateUser(payload));
};

export const updateOwnPassword = async (password: string): Promise<void> => {
  assertNoError(await supabase.auth.updateUser({ password }));
};

export const getAccessToken = async (): Promise<string | undefined> => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.access_token;
};

const edgeFunctionUrl = (name: string): string => {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
  return `${supabaseUrl}/functions/v1/${name}`;
};

export const requestUserDataExport = (token: string): Promise<Response> =>
  fetch(edgeFunctionUrl('user-data-export'), {
    headers: { Authorization: `Bearer ${token}` },
  });

export const requestAccountDeletion = async (token: string): Promise<AccountDeletionResponse> => {
  const res = await fetch(edgeFunctionUrl('user-account-delete'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Solicitado pelo usuário via Configurações' }),
  });
  return await res.json() as AccountDeletionResponse;
};

export const cancelAccountDeletion = async (token: string): Promise<{ ok: boolean }> => {
  const res = await fetch(edgeFunctionUrl('user-account-delete'), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return await res.json() as { ok: boolean };
};
