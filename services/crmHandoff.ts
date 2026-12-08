import { supabase } from "./supabase";
import { getCRMUrl } from "../lib/crmRouting";
import { assertNoError } from "../utils/supabase";

type HandoffResponse = {
  success?: boolean;
  redirect_url?: string;
  error?: string;
};

export async function createCrmHandoff(targetPath = "/"): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  const refreshToken = sessionData.session?.refresh_token;

  if (!accessToken || !refreshToken) {
    throw new Error("Sessão inválida para handoff CRM.");
  }

  const { data, error } = await supabase.functions.invoke("crm-auth-handoff", {
    body: {
      action: "create",
      accessToken,
      refreshToken,
      targetPath,
    },
  });

  if (error) {
    throw new Error(error.message || "Falha ao criar handoff CRM.");
  }

  const payload = (data || {}) as HandoffResponse;
  if (!payload.success || !payload.redirect_url) {
    throw new Error(payload.error || "Resposta inválida do handoff CRM.");
  }

  return payload.redirect_url;
}

type ConsumeHandoffResponse = HandoffResponse & {
  session?: { access_token?: unknown; refresh_token?: unknown };
};

/** Troca o código de handoff (`?handoff=`) por uma sessão e a grava no cliente. Lança se o código não vale. */
export async function consumeCrmHandoff(code: string): Promise<void> {
  const data = assertNoError(await supabase.functions.invoke("crm-auth-handoff", {
    body: { action: "consume", code },
  })) as ConsumeHandoffResponse | null;
  if (!data?.success || !data?.session?.access_token || !data?.session?.refresh_token) {
    throw new Error(data?.error || "handoff_invalid");
  }

  assertNoError(await supabase.auth.setSession({
    access_token: String(data.session.access_token),
    refresh_token: String(data.session.refresh_token),
  }));
}

export function openCRMStandaloneFallback(): void {
  window.location.assign(getCRMUrl("conversations"));
}
