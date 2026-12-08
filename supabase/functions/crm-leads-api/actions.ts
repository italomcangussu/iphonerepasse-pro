// POST actions of crm-leads-api: one handler per action, each validating its
// payload and calling one RPC. n8n and the CRM call these by name.
import { createServiceClient, jsonResponse, sanitizeText } from "../_shared/crm.ts";

type Supabase = ReturnType<typeof createServiceClient>;
type Payload = Record<string, unknown>;
type ActionHandler = (supabase: Supabase, payload: Payload) => Promise<Response>;

// Columns n8n may write through upsert_lead_state (contract with the
// workflow: a field missing here is silently dropped).
const LEAD_STATE_FIELDS = new Set([
  "interest_type",
  "desired_model",
  "desired_capacity",
  "desired_color",
  "desired_condition",
  "has_tradein",
  "tradein_asked",
  "tradein_model",
  "tradein_model_accepted",
  "tradein_rejected_reason",
  "tradein_capacity",
  "tradein_color",
  "tradein_scratches",
  "tradein_liquid_contact",
  "tradein_side_marks",
  "tradein_parts_swapped",
  "tradein_has_box_cable",
  "tradein_battery_pct",
  "tradein_battery_suspect",
  "tradein_apple_warranty",
  "tradein_warranty_until",
  "tradein_disqualified",
  "preferred_city",
  "stock_city",
  "cross_city_situation",
  "stock_item_id",
  "hdi_city_needed",
  "client_outside_ce",
  "card_brand",
  "cash_entry_asked",
  "cash_entry_intent",
  "cash_entry_amount",
  "simulation_done",
  "simulation_count",
  "last_simulation_total",
  "secondary_color_simulation",
  "proposal_accepted",
  "reservation_intent",
  "pix_data_sent",
  "pix_paid",
  "pix_amount",
  "pickup_datetime",
  "pickup_city",
  "cadastro_solicitado",
  "cadastro_nome_completo",
  "cadastro_data_nascimento",
  "cadastro_cpf",
  "cadastro_contato",
  "cadastro_completo",
  "commerce_state",
  "tradein_assessment",
  "quote_versions",
  "state_version",
]);

const pickLeadState = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([key]) => LEAD_STATE_FIELDS.has(key)),
  );
};

const plainObject = (value: unknown): Payload =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Payload : {};

/** Optional integer field: null when absent, NaN-able number otherwise. */
const optionalNumber = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/** First truthy value among the aliases (n8n sends snake_case, older callers camelCase). */
const field = (payload: Payload, ...aliases: string[]): unknown =>
  aliases.reduce<unknown>((found, alias) => found || payload[alias], undefined);

const leadIdOf = (payload: Payload) => sanitizeText(field(payload, "lead_id", "leadId"));

const missing = (message: string) => jsonResponse({ error: message }, 400);
const LEAD_ID_REQUIRED = "lead_id é obrigatório.";

/** Calls the RPC and answers `{ success: true, data }`, or 500 with the error. */
const rpcData = async (supabase: Supabase, fn: string, args: Payload): Promise<Response> => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return jsonResponse({ error: error.message }, 500);
  return jsonResponse({ success: true, data });
};

const updateBasic: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  if (!leadId) return Promise.resolve(missing(LEAD_ID_REQUIRED));
  return rpcData(supabase, "update_lead_basic_data", {
    p_lead_id: leadId,
    p_name: sanitizeText(payload.name),
    p_email: sanitizeText(payload.email),
    p_tags: payload.tags ?? null,
  });
};

const upsertLeadState: ActionHandler = async (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const state = pickLeadState(payload.state || payload.lead_state || payload);
  if (!leadId) return missing(LEAD_ID_REQUIRED);
  if (Object.keys(state).length === 0) return missing("state não possui campos válidos.");

  const { data, error } = await supabase.rpc("upsert_lead_state", { p_lead_id: leadId, p_state: state });
  if (error) return jsonResponse({ error: error.message }, 500);
  return jsonResponse({ success: true, lead_state: data });
};

/** null when absent; otherwise valid only as a safe integer at or above `min`. */
const isValidOptionalInteger = (value: number | null, min = Number.MIN_SAFE_INTEGER) =>
  value === null || (Number.isSafeInteger(value) && value >= min);

const commerceStateError = (message: string): Response =>
  /stale commerce state version/i.test(message)
    ? jsonResponse({ error: message, code: "state_version_conflict" }, 409)
    : jsonResponse({ error: message, code: "commerce_state_update_failed" }, 500);

const upsertCommerceState: ActionHandler = async (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const expectedVersion = optionalNumber(payload.expected_version ?? payload.expectedVersion);
  if (!leadId) return missing(LEAD_ID_REQUIRED);
  if (!isValidOptionalInteger(expectedVersion)) return missing("expected_version inválido.");

  const { data, error } = await supabase.rpc("upsert_repasse_commerce_state", {
    p_lead_id: leadId,
    p_expected_version: expectedVersion,
    p_state: field(payload, "commerce_state", "commerceState") || {},
    p_tradein: field(payload, "tradein_assessment", "tradeinAssessment") || {},
    p_quotes: field(payload, "quote_versions", "quoteVersions") || [],
  });
  if (error) return commerceStateError(error.message);
  return jsonResponse({ success: true, lead_state: data });
};

/** The optional telemetry of an AI turn, with null and empty defaults. */
const turnEventDetails = (payload: Payload) => ({
  p_conversation_id: sanitizeText(field(payload, "conversation_id", "conversationId")) || null,
  p_outcome: sanitizeText(payload.outcome) || null,
  p_stage_timings: field(payload, "stage_timings", "stageTimings") || {},
  p_metadata: payload.metadata || {},
});

const recordAiTurnEvent: ActionHandler = async (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const turnId = sanitizeText(field(payload, "turn_id", "turnId"));
  const eventAction = sanitizeText(field(payload, "event_action", "eventAction", "next_action", "nextAction"));
  const durationMs = optionalNumber(payload.duration_ms ?? payload.durationMs);
  if (!leadId || !turnId || !eventAction) {
    return missing("lead_id, turn_id e event_action são obrigatórios.");
  }
  if (!isValidOptionalInteger(durationMs, 0)) return missing("duration_ms inválido.");

  const { data, error } = await supabase.rpc("record_ai_turn_event", {
    p_turn_id: turnId,
    p_lead_id: leadId,
    p_action: eventAction,
    p_duration_ms: durationMs,
    ...turnEventDetails(payload),
  });
  if (error) return jsonResponse({ error: error.message, code: "ai_turn_event_failed" }, 500);
  return jsonResponse({ success: true, event: data });
};

const updateMemory: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  if (!leadId) return Promise.resolve(missing(LEAD_ID_REQUIRED));
  return rpcData(supabase, "update_lead_memory", {
    p_lead_id: leadId,
    p_summary_short: sanitizeText(payload.summary_short || payload.summaryShort),
    p_summary_operational: sanitizeText(payload.summary_operational || payload.summaryOperational),
  });
};

const updateFunnel: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  if (!leadId) return Promise.resolve(missing(LEAD_ID_REQUIRED));
  return rpcData(supabase, "update_lead_funnel", {
    p_lead_id: leadId,
    p_funnel_stage: sanitizeText(payload.funnel_stage || payload.funnelStage),
    p_intent: sanitizeText(payload.intent),
    p_reason: sanitizeText(payload.reason),
    p_funnel_id: sanitizeText(payload.funnel_id || payload.funnelId),
  });
};

const markCustomer: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  if (!leadId) return Promise.resolve(missing(LEAD_ID_REQUIRED));
  return rpcData(supabase, "mark_lead_as_customer", {
    p_lead_id: leadId,
    p_customer_id: sanitizeText(payload.customer_id || payload.customerId),
  });
};

const moveStage: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const toStage = sanitizeText(payload.to_stage || payload.toStage || payload.funnel_stage);
  if (!leadId || !toStage) return Promise.resolve(missing("lead_id e to_stage são obrigatórios."));
  return rpcData(supabase, "move_crm_lead_stage", {
    p_lead_id: leadId,
    p_to_stage: toStage,
    p_to_funnel_id: sanitizeText(payload.to_funnel_id || payload.toFunnelId),
    p_changed_by: null,
    p_notes: sanitizeText(payload.notes || payload.reason),
  });
};

const applyChannel: ActionHandler = (supabase, payload) => {
  const conversationId = sanitizeText(payload.conversation_id || payload.conversationId);
  const channelId = sanitizeText(payload.channel_id || payload.channelId);
  if (!conversationId || !channelId) {
    return Promise.resolve(missing("conversation_id e channel_id são obrigatórios."));
  }
  return rpcData(supabase, "crm_apply_channel_to_conversation", {
    p_conversation_id: conversationId,
    p_channel_id: channelId,
    p_changed_by: null,
    p_reason: sanitizeText(payload.reason),
  });
};

const refreshPurchaseMetrics: ActionHandler = async (supabase, payload) => {
  const leadId = leadIdOf(payload);
  if (!leadId) return missing(LEAD_ID_REQUIRED);

  const { error } = await supabase.rpc("crm_refresh_lead_purchase_metrics", { p_lead_id: leadId });
  if (error) return jsonResponse({ error: error.message }, 500);
  return jsonResponse({ success: true, leadId });
};

const addNote: ActionHandler = async (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const note = sanitizeText(payload.note || payload.content);
  if (!leadId || !note) return missing("lead_id e note são obrigatórios.");

  const { data, error } = await supabase.rpc("add_lead_note", { p_lead_id: leadId, p_note: note, p_created_by: null });
  if (error) return jsonResponse({ error: error.message }, 500);
  return jsonResponse({ success: true, messageId: data });
};

const bulkUpdate: ActionHandler = async (supabase, payload) => {
  const storeId = sanitizeText(payload.store_id || payload.storeId);
  if (!storeId) return missing("store_id é obrigatório.");

  const { data, error } = await supabase.rpc("bulk_update_leads", {
    p_store_id: storeId,
    p_filters: plainObject(payload.filters),
    p_patch: plainObject(payload.patch),
  });
  if (error) return jsonResponse({ error: error.message }, 500);
  return jsonResponse({ success: true, updated: Number(data || 0) });
};

const transferStore: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const toStoreId = sanitizeText(payload.to_store_id || payload.toStoreId);
  if (!leadId || !toStoreId) return Promise.resolve(missing("lead_id e to_store_id são obrigatórios."));
  return rpcData(supabase, "transfer_lead_store", { p_lead_id: leadId, p_to_store_id: toStoreId });
};

const setCustomField: ActionHandler = (supabase, payload) => {
  const leadId = leadIdOf(payload);
  const fieldId = sanitizeText(payload.field_id || payload.fieldId);
  if (!leadId || !fieldId) return Promise.resolve(missing("lead_id e field_id são obrigatórios."));
  return rpcData(supabase, "set_lead_custom_field", {
    p_lead_id: leadId,
    p_field_id: fieldId,
    p_value: payload.value ?? {},
  });
};

export const LEAD_ACTIONS: Record<string, ActionHandler> = {
  update_basic: updateBasic,
  upsert_lead_state: upsertLeadState,
  upsert_commerce_state: upsertCommerceState,
  record_ai_turn_event: recordAiTurnEvent,
  update_memory: updateMemory,
  update_funnel: updateFunnel,
  mark_customer: markCustomer,
  move_stage: moveStage,
  apply_channel: applyChannel,
  refresh_purchase_metrics: refreshPurchaseMetrics,
  add_note: addNote,
  bulk_update: bulkUpdate,
  transfer_store: transferStore,
  set_custom_field: setCustomField,
};

/** Runs the named action, or answers 400 when no action has that name. */
export const runLeadAction = (supabase: Supabase, action: string, payload: Payload): Promise<Response> => {
  const run = Object.hasOwn(LEAD_ACTIONS, action) ? LEAD_ACTIONS[action] : null;
  if (!run) return Promise.resolve(jsonResponse({ error: `Ação não suportada: ${action}` }, 400));
  return run(supabase, payload);
};
