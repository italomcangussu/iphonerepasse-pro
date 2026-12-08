// Acesso a dados da tela de Garantias (link público e datas gravadas na venda). A tela usa só este módulo.
import { assertNoError } from '../utils/supabase';
import { supabase, supabaseAnonKey, supabaseUrl } from './supabase';

/** Token da sessão; renova quando falta ou expira em menos de 30 s. */
const resolveWarrantyAccessToken = async (): Promise<string> => {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    throw new Error(sessionError.message || 'Nao foi possivel validar sua sessao.');
  }

  let accessToken = sessionData.session?.access_token;
  const nowInSeconds = Math.floor(Date.now() / 1000);
  const expiresAt = sessionData.session?.expires_at ?? 0;

  if (!accessToken || expiresAt <= nowInSeconds + 30) {
    const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
    if (refreshError) {
      throw new Error('Sessao expirada. Faca login novamente.');
    }
    accessToken = refreshed.session?.access_token;
  }

  if (!accessToken) {
    throw new Error('Sessao expirada. Faca login novamente.');
  }
  return accessToken;
};

/** Gera (ou devolve) o link público do certificado pela edge function `warranty-link-create`. */
export const requestWarrantyPublicLink = async (saleId: string): Promise<string> => {
  const accessToken = await resolveWarrantyAccessToken();

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Configuracao do Supabase ausente no frontend.');
  }

  const response = await fetch(`${supabaseUrl}/functions/v1/warranty-link-create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({ saleId })
  });

  const payload = (await response.json().catch(() => null)) as { publicUrl?: string; error?: string; message?: string } | null;
  if (!response.ok) {
    throw new Error(payload?.error || payload?.message || `Falha ao gerar link (${response.status}).`);
  }

  const link = payload?.publicUrl;
  if (!link) {
    throw new Error('Resposta invalida ao gerar link da garantia.');
  }
  return link;
};

export const updateSaleWarrantyDates = async (
  saleId: string,
  dates: { saleDate: Date; warrantyExpiresAt: string },
): Promise<void> => {
  const { error } = await supabase
    .from('sales')
    .update({
      date: dates.saleDate.toISOString(),
      warranty_expires_at: dates.warrantyExpiresAt
    })
    .eq('id', saleId);

  if (error) {
    throw error;
  }
};

/** Apagar a garantia = tirar o vencimento da venda (a venda continua). */
export const clearSaleWarranty = async (saleId: string): Promise<void> => {
  assertNoError(await supabase
    .from('sales')
    .update({ warranty_expires_at: null })
    .eq('id', saleId));
};
