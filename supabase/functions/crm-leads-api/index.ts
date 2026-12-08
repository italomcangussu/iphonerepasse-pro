/// <reference lib="deno.ns" />
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {
  corsHeaders,
  createServiceClient,
  jsonResponse,
  parseJsonBody,
  requireAuthenticatedRole,
  sanitizeText,
} from "../_shared/crm.ts";
import { runLeadAction } from "./actions.ts";

type LeadsActionBody = {
  action?: string;
  payload?: Record<string, unknown>;
};

const checkN8NKey = (req: Request): boolean => {
  const expected = String(Deno.env.get("CRM_N8N_API_KEY") || "").trim();
  if (!expected) return false;
  const incoming = String(req.headers.get("x-api-key") || "").trim();
  return incoming !== "" && incoming === expected;
};

const shouldIncludeLeadState = (url: URL, isN8NRequest: boolean): boolean => {
  const includeState = sanitizeText(url.searchParams.get("include_state"));
  return includeState === "true" || (isN8NRequest && url.searchParams.get("include_state") !== "false");
};

const keepOnlyLatestSearchLeadItem = (data: unknown): unknown => {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  const record = data as Record<string, unknown>;
  if (!Array.isArray(record.items)) return data;
  const latestItem = record.items.length > 0 ? record.items[0] : null;
  return {
    ...record,
    items: latestItem ? [latestItem] : [],
    limit: 1,
  };
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let supabase;
  try {
    supabase = createServiceClient();
  } catch (error: any) {
    return jsonResponse({ error: error?.message || "Failed to initialize Supabase." }, 500);
  }

  const isN8NRequest = checkN8NKey(req);
  let authenticated = false;
  if (isN8NRequest) {
    authenticated = true;
  } else {
    try {
      await requireAuthenticatedRole(req, supabase);
      authenticated = true;
    } catch {
      authenticated = false;
    }
  }

  if (!authenticated) {
    return jsonResponse({ error: "Unauthorized. Use x-api-key ou Bearer válido." }, 401);
  }

  if (req.method === "GET") {
    const url = new URL(req.url);
    const leadId = sanitizeText(url.searchParams.get("lead_id"));
    const includeCustom = sanitizeText(url.searchParams.get("include_custom_values")) === "true";
    const includeState = shouldIncludeLeadState(url, isN8NRequest);

    if (leadId) {
      const [{ data, error }, { data: customValues, error: customError }, { data: leadState, error: stateError }] = await Promise.all([
        supabase.rpc("get_lead_full_data", { p_lead_id: leadId }),
        includeCustom
          ? supabase.rpc("get_lead_custom_values", { p_lead_id: leadId })
          : Promise.resolve({ data: null, error: null }),
        includeState
          ? supabase.rpc("get_lead_state", { p_lead_id: leadId })
          : Promise.resolve({ data: null, error: null }),
      ]);

      if (error) return jsonResponse({ error: error.message }, 500);
      if (customError) return jsonResponse({ error: customError.message }, 500);
      if (stateError) return jsonResponse({ error: stateError.message }, 500);
      return jsonResponse({ success: true, data, custom_values: customValues || {}, ...(includeState ? { lead_state: leadState || {} } : {}) });
    }

    const storeId = sanitizeText(url.searchParams.get("store_id"));
    if (!storeId) return jsonResponse({ error: "store_id é obrigatório." }, 400);

    const search = sanitizeText(url.searchParams.get("search"));
    const funnelStage = sanitizeText(url.searchParams.get("funnel_stage"));
    const salesStage = sanitizeText(url.searchParams.get("sales_stage"));
    const sourceChannelId = sanitizeText(url.searchParams.get("source_channel_id"));
    const isCustomerRaw = sanitizeText(url.searchParams.get("is_customer"));
    const includeListState = shouldIncludeLeadState(url, isN8NRequest);
    const limit = Number(url.searchParams.get("limit") || "50");
    const offset = Number(url.searchParams.get("offset") || "0");

    const filters: Record<string, unknown> = {};
    if (search) filters.search = search;
    if (funnelStage) filters.funnel_stage = funnelStage;
    if (salesStage) filters.sales_stage = salesStage;
    if (sourceChannelId) filters.source_channel_id = sourceChannelId;
    if (isCustomerRaw === "true" || isCustomerRaw === "false") {
      filters.is_customer = isCustomerRaw === "true";
    }

    const { data, error } = await supabase.rpc("search_leads", {
      p_store_id: storeId,
      p_filters: filters,
      p_limit: Number.isFinite(limit) ? limit : 50,
      p_offset: Number.isFinite(offset) ? offset : 0,
    });

    if (error) return jsonResponse({ error: error.message }, 500);
    if (includeListState && data && typeof data === "object" && !Array.isArray(data) && Array.isArray((data as any).items)) {
      const items = (data as any).items as Array<Record<string, unknown>>;
      const leadIds = items.map((item) => sanitizeText(item.id)).filter(Boolean) as string[];
      if (leadIds.length > 0) {
        const { data: states, error: statesError } = await supabase
          .from("lead_state")
          .select("*")
          .in("lead_id", leadIds);
        if (statesError) return jsonResponse({ error: statesError.message }, 500);
        const statesByLeadId = new Map((states || []).map((state: any) => [String(state.lead_id), state]));
        (data as any).items = items.map((item) => ({
          ...item,
          lead_state: statesByLeadId.get(String(item.id)) || null,
        }));
      }
    }
    return jsonResponse({ success: true, data: isN8NRequest ? keepOnlyLatestSearchLeadItem(data) : data });
  }

  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const body = await parseJsonBody<LeadsActionBody>(req);
  if (!body) return jsonResponse({ error: "Invalid JSON body." }, 400);

  const action = sanitizeText(body.action);
  const payload = (body.payload && typeof body.payload === "object" && !Array.isArray(body.payload))
    ? body.payload
    : {};

  if (!action) return jsonResponse({ error: "action é obrigatório." }, 400);

  return runLeadAction(supabase, action, payload);
};

if (import.meta.main) {
  Deno.serve(handler);
}
