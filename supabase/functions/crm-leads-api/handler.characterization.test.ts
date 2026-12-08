// Characterization tests for crm-leads-api.
//
// They run `handler` end-to-end against the in-memory Supabase
// (`_shared/testing/fake_supabase.ts`) and pin what it does TODAY: who gets
// in, which RPC each action calls with which arguments, and what comes back.
// n8n depends on this API (lead_state allowlist, latest-item list, 409 on a
// stale commerce state), so these tests are the contract with the workflow.

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  FAKE_SUPABASE_URL,
  type FakeSupabase,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { handler } from "./index.ts";

type Json = Record<string, unknown>;

const N8N_KEY = "n8n-test-key";
const ENDPOINT = "https://edge.local/crm-leads-api";

type Credential = "n8n" | "bearer" | "none";

const authHeaders = (credential: Credential): Record<string, string> => {
  if (credential === "n8n") return { "x-api-key": N8N_KEY };
  if (credential === "bearer") return { Authorization: "Bearer user-token" };
  return {};
};

const get = (query: string, credential: Credential = "n8n"): Request =>
  new Request(`${ENDPOINT}?${query}`, { method: "GET", headers: authHeaders(credential) });

const post = (body: unknown, credential: Credential = "n8n"): Request =>
  new Request(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(credential) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const send = async (request: Request): Promise<{ status: number; body: Json }> => {
  const response = await handler(request);
  const text = await response.text();
  return { status: response.status, body: text.startsWith("{") ? JSON.parse(text) : { text } };
};

/** Bearer tokens resolve to user-1, an admin. */
const signedInUser = (call: { url: string }): Response | null =>
  call.url.startsWith(`${FAKE_SUPABASE_URL}/auth/v1/user`)
    ? new Response(JSON.stringify({ id: "user-1", aud: "authenticated" }), { status: 200 })
    : null;

const baseOptions = (overrides: Partial<FakeSupabaseOptions> = {}): FakeSupabaseOptions => ({
  tables: { user_profiles: [{ id: "user-1", role: "admin" }] },
  external: signedInUser,
  ...overrides,
});

/** Runs with CRM_N8N_API_KEY set, restoring the env afterwards. */
const withApi = async (
  options: FakeSupabaseOptions,
  fn: (fake: FakeSupabase) => Promise<void>,
): Promise<void> => {
  const previous = Deno.env.get("CRM_N8N_API_KEY");
  Deno.env.set("CRM_N8N_API_KEY", N8N_KEY);
  try {
    await withFakeSupabase(options, fn);
  } finally {
    if (previous === undefined) Deno.env.delete("CRM_N8N_API_KEY");
    else Deno.env.set("CRM_N8N_API_KEY", previous);
  }
};

const rpcArgs = (fake: FakeSupabase, name: string): Json[] =>
  fake.callsTo(`rpc:${name}`).map((call) => call.body as Json);

/** A PostgREST error for an RPC: the handler sees `error.message`. */
const rpcFailure = (message: string) => () => {
  throw new Error(message);
};

// ─── Authentication ───────────────────────────────────────────────────────────

Deno.test("OPTIONS answers the CORS preflight", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(new Request(ENDPOINT, { method: "OPTIONS" }));
    assertEquals(status, 200);
    assertEquals(body, { text: "ok" });
  });
});

Deno.test("without x-api-key or bearer the request is refused with 401", async () => {
  await withApi(baseOptions({ rpc: { get_lead_full_data: () => ({ id: "lead-1" }) } }), async (fake) => {
    const { status, body } = await send(get("lead_id=lead-1", "none"));
    assertEquals(status, 401);
    assertEquals(body.error, "Unauthorized. Use x-api-key ou Bearer válido.");
    assertEquals(fake.callsTo("rpc:get_lead_full_data").length, 0);
  });
});

Deno.test("a wrong x-api-key is refused with 401", async () => {
  await withApi(baseOptions(), async () => {
    const request = new Request(`${ENDPOINT}?lead_id=lead-1`, { headers: { "x-api-key": "wrong" } });
    const { status } = await send(request);
    assertEquals(status, 401);
  });
});

Deno.test("an invalid bearer token is refused with 401", async () => {
  const options = baseOptions({
    external: () => new Response(JSON.stringify({ message: "invalid JWT" }), { status: 401 }),
  });
  await withApi(options, async () => {
    const { status } = await send(get("lead_id=lead-1", "bearer"));
    assertEquals(status, 401);
  });
});

Deno.test("a valid bearer token of a CRM user is accepted", async () => {
  await withApi(baseOptions({ rpc: { get_lead_full_data: () => ({ id: "lead-1" }) } }), async () => {
    const { status, body } = await send(get("lead_id=lead-1", "bearer"));
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, data: { id: "lead-1" } });
  });
});

// ─── GET one lead ─────────────────────────────────────────────────────────────

const leadRpcs = {
  get_lead_full_data: () => ({ id: "lead-1", name: "Maria" }),
  get_lead_custom_values: () => ({ cpf: "123" }),
  get_lead_state: () => ({ lead_id: "lead-1", desired_model: "iPhone 13" }),
};

Deno.test("n8n gets the lead with its lead_state by default", async () => {
  await withApi(baseOptions({ rpc: leadRpcs }), async (fake) => {
    const { status, body } = await send(get("lead_id=lead-1"));
    assertEquals(status, 200);
    assertEquals(body, {
      success: true,
      data: { id: "lead-1", name: "Maria" },
      custom_values: {},
      lead_state: { lead_id: "lead-1", desired_model: "iPhone 13" },
    });
    assertEquals(rpcArgs(fake, "get_lead_full_data"), [{ p_lead_id: "lead-1" }]);
    assertEquals(rpcArgs(fake, "get_lead_state"), [{ p_lead_id: "lead-1" }]);
    assertEquals(fake.callsTo("rpc:get_lead_custom_values").length, 0);
  });
});

Deno.test("n8n can opt out of lead_state with include_state=false", async () => {
  await withApi(baseOptions({ rpc: leadRpcs }), async (fake) => {
    const { body } = await send(get("lead_id=lead-1&include_state=false"));
    assertEquals("lead_state" in body, false);
    assertEquals(fake.callsTo("rpc:get_lead_state").length, 0);
  });
});

Deno.test("a signed-in user gets lead_state only with include_state=true", async () => {
  await withApi(baseOptions({ rpc: leadRpcs }), async () => {
    const without = await send(get("lead_id=lead-1", "bearer"));
    assertEquals("lead_state" in without.body, false);
    const withState = await send(get("lead_id=lead-1&include_state=true", "bearer"));
    assertEquals(withState.body.lead_state, { lead_id: "lead-1", desired_model: "iPhone 13" });
  });
});

Deno.test("include_custom_values=true adds the custom values", async () => {
  await withApi(baseOptions({ rpc: leadRpcs }), async (fake) => {
    const { body } = await send(get("lead_id=lead-1&include_custom_values=true&include_state=false"));
    assertEquals(body.custom_values, { cpf: "123" });
    assertEquals(rpcArgs(fake, "get_lead_custom_values"), [{ p_lead_id: "lead-1" }]);
  });
});

Deno.test("a missing lead_state comes back as an empty object", async () => {
  await withApi(baseOptions({ rpc: { ...leadRpcs, get_lead_state: () => null } }), async () => {
    const { body } = await send(get("lead_id=lead-1"));
    assertEquals(body.lead_state, {});
  });
});

Deno.test("an RPC error on the lead read answers 500 with the message", async () => {
  await withApi(baseOptions({ rpc: { ...leadRpcs, get_lead_state: rpcFailure("state boom") } }), async () => {
    const { status, body } = await send(get("lead_id=lead-1"));
    assertEquals(status, 500);
    assert(String(body.error).includes("state boom"));
  });
});

// ─── GET lead list ────────────────────────────────────────────────────────────

const searchResult = () => ({
  items: [{ id: "lead-new", name: "Nova" }, { id: "lead-old", name: "Antiga" }],
  total: 2,
  limit: 50,
});

Deno.test("the list requires store_id", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(get("search=ana"));
    assertEquals(status, 400);
    assertEquals(body.error, "store_id é obrigatório.");
  });
});

Deno.test("the list forwards every filter, sales_stage included, to search_leads", async () => {
  await withApi(baseOptions({ rpc: { search_leads: searchResult } }), async (fake) => {
    await send(get(
      "store_id=store-1&search=ana&funnel_stage=novo&sales_stage=negociacao&source_channel_id=ch-1&is_customer=true&limit=10&offset=20&include_state=false",
    ));
    assertEquals(rpcArgs(fake, "search_leads"), [{
      p_store_id: "store-1",
      p_filters: {
        search: "ana",
        funnel_stage: "novo",
        sales_stage: "negociacao",
        source_channel_id: "ch-1",
        is_customer: true,
      },
      p_limit: 10,
      p_offset: 20,
    }]);
  });
});

Deno.test("the list ignores an unknown is_customer value and a non-numeric limit", async () => {
  await withApi(baseOptions({ rpc: { search_leads: searchResult } }), async (fake) => {
    await send(get("store_id=store-1&is_customer=talvez&limit=abc&include_state=false"));
    assertEquals(rpcArgs(fake, "search_leads"), [{ p_store_id: "store-1", p_filters: {}, p_limit: 50, p_offset: 0 }]);
  });
});

Deno.test("n8n gets only the latest search item, with limit 1", async () => {
  await withApi(baseOptions({ rpc: { search_leads: searchResult } }), async () => {
    const { body } = await send(get("store_id=store-1&include_state=false"));
    assertEquals(body.data, { items: [{ id: "lead-new", name: "Nova" }], total: 2, limit: 1 });
  });
});

Deno.test("n8n gets an empty item list when the search finds nothing", async () => {
  await withApi(baseOptions({ rpc: { search_leads: () => ({ items: [], total: 0 }) } }), async () => {
    const { body } = await send(get("store_id=store-1"));
    assertEquals(body.data, { items: [], total: 0, limit: 1 });
  });
});

Deno.test("a signed-in user gets the full search result", async () => {
  await withApi(baseOptions({ rpc: { search_leads: searchResult } }), async () => {
    const { body } = await send(get("store_id=store-1", "bearer"));
    assertEquals(body.data, searchResult());
  });
});

Deno.test("with state, each listed lead carries its lead_state row (or null)", async () => {
  const options = baseOptions({ rpc: { search_leads: searchResult } });
  await withApi(options, async (fake) => {
    // The fake PostgREST does not model `in.(…)`; answer that one read here.
    const fakeFetch = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      if (url.pathname === "/rest/v1/lead_state") {
        assertEquals(url.searchParams.get("lead_id"), "in.(lead-new,lead-old)");
        return Promise.resolve(new Response(JSON.stringify([{ lead_id: "lead-old", desired_model: "iPhone 12" }])));
      }
      return fakeFetch(request);
    };
    try {
      const { body } = await send(get("store_id=store-1&include_state=true", "bearer"));
      assertEquals((body.data as Json).items, [
        { id: "lead-new", name: "Nova", lead_state: null },
        { id: "lead-old", name: "Antiga", lead_state: { lead_id: "lead-old", desired_model: "iPhone 12" } },
      ]);
    } finally {
      globalThis.fetch = fakeFetch;
    }
    assertEquals(fake.callsTo("rpc:search_leads").length, 1);
  });
});

// ─── POST gate ────────────────────────────────────────────────────────────────

Deno.test("methods other than GET and POST answer 405", async () => {
  await withApi(baseOptions(), async () => {
    const { status } = await send(new Request(ENDPOINT, { method: "PATCH", headers: authHeaders("n8n") }));
    assertEquals(status, 405);
  });
});

Deno.test("an unparseable body answers 400", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post("{nope"));
    assertEquals(status, 400);
    assertEquals(body.error, "Invalid JSON body.");
  });
});

Deno.test("a body without action answers 400", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ payload: { lead_id: "lead-1" } }));
    assertEquals(status, 400);
    assertEquals(body.error, "action é obrigatório.");
  });
});

Deno.test("an unknown action answers 400 naming it", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ action: "explode", payload: {} }));
    assertEquals(status, 400);
    assertEquals(body.error, "Ação não suportada: explode");
  });
});

// ─── upsert_lead_state (the n8n allowlist) ────────────────────────────────────

/** Every column n8n may write through upsert_lead_state. */
const LEAD_STATE_CONTRACT = [
  "interest_type", "desired_model", "desired_capacity", "desired_color", "desired_condition",
  "has_tradein", "tradein_asked", "tradein_model", "tradein_model_accepted", "tradein_rejected_reason",
  "tradein_capacity", "tradein_color", "tradein_scratches", "tradein_liquid_contact", "tradein_side_marks",
  "tradein_parts_swapped", "tradein_has_box_cable", "tradein_battery_pct", "tradein_battery_suspect",
  "tradein_apple_warranty", "tradein_warranty_until", "tradein_disqualified", "preferred_city",
  "stock_city", "cross_city_situation", "stock_item_id", "hdi_city_needed", "client_outside_ce",
  "card_brand", "cash_entry_asked", "cash_entry_intent", "cash_entry_amount", "simulation_done",
  "simulation_count", "last_simulation_total", "secondary_color_simulation", "proposal_accepted",
  "reservation_intent", "pix_data_sent", "pix_paid", "pix_amount", "pickup_datetime", "pickup_city",
  "cadastro_solicitado", "cadastro_nome_completo", "cadastro_data_nascimento", "cadastro_cpf",
  "cadastro_contato", "cadastro_completo", "commerce_state", "tradein_assessment", "quote_versions",
  "state_version",
];

Deno.test("upsert_lead_state passes every allowlisted field and drops the rest", async () => {
  const state: Json = Object.fromEntries(LEAD_STATE_CONTRACT.map((field, index) => [field, `v${index}`]));
  const payloadState = { ...state, webhook_payload: "x", lead_id: "intruder", memory: { a: 1 } };
  await withApi(baseOptions({ rpc: { upsert_lead_state: () => ({ lead_id: "lead-1" }) } }), async (fake) => {
    const { status, body } = await send(post({ action: "upsert_lead_state", payload: { lead_id: "lead-1", state: payloadState } }));
    assertEquals(status, 200);
    assertEquals(body, { success: true, lead_state: { lead_id: "lead-1" } });
    assertEquals(rpcArgs(fake, "upsert_lead_state"), [{ p_lead_id: "lead-1", p_state: state }]);
  });
});

Deno.test("upsert_lead_state reads the state from state, lead_state or the payload itself", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({ action: "upsert_lead_state", payload: { leadId: "lead-1", lead_state: { tradein_asked: true } } }));
    await send(post({ action: "upsert_lead_state", payload: { lead_id: "lead-2", cash_entry_amount: 500 } }));
    assertEquals(rpcArgs(fake, "upsert_lead_state"), [
      { p_lead_id: "lead-1", p_state: { tradein_asked: true } },
      { p_lead_id: "lead-2", p_state: { cash_entry_amount: 500 } },
    ]);
  });
});

Deno.test("upsert_lead_state without valid fields answers 400 and writes nothing", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { status, body } = await send(post({ action: "upsert_lead_state", payload: { lead_id: "lead-1", state: { foo: 1 } } }));
    assertEquals(status, 400);
    assertEquals(body.error, "state não possui campos válidos.");
    assertEquals(fake.callsTo("rpc:upsert_lead_state").length, 0);
  });
});

Deno.test("upsert_lead_state without lead_id answers 400", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ action: "upsert_lead_state", payload: { state: { tradein_asked: true } } }));
    assertEquals(status, 400);
    assertEquals(body.error, "lead_id é obrigatório.");
  });
});

// ─── upsert_commerce_state (optimistic concurrency) ───────────────────────────

Deno.test("upsert_commerce_state sends the versioned state to the RPC", async () => {
  await withApi(baseOptions({ rpc: { upsert_repasse_commerce_state: () => ({ state_version: 4 }) } }), async (fake) => {
    const { status, body } = await send(post({
      action: "upsert_commerce_state",
      payload: {
        leadId: "lead-1",
        expectedVersion: "3",
        commerceState: { stage: "quote" },
        tradeinAssessment: { model: "iPhone 11" },
        quoteVersions: [{ v: 1 }],
      },
    }));
    assertEquals(status, 200);
    assertEquals(body, { success: true, lead_state: { state_version: 4 } });
    assertEquals(rpcArgs(fake, "upsert_repasse_commerce_state"), [{
      p_lead_id: "lead-1",
      p_expected_version: 3,
      p_state: { stage: "quote" },
      p_tradein: { model: "iPhone 11" },
      p_quotes: [{ v: 1 }],
    }]);
  });
});

Deno.test("upsert_commerce_state without expected_version sends null and empty defaults", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({ action: "upsert_commerce_state", payload: { lead_id: "lead-1" } }));
    assertEquals(rpcArgs(fake, "upsert_repasse_commerce_state"), [{
      p_lead_id: "lead-1",
      p_expected_version: null,
      p_state: {},
      p_tradein: {},
      p_quotes: [],
    }]);
  });
});

Deno.test("upsert_commerce_state rejects a non-integer expected_version", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { status, body } = await send(post({ action: "upsert_commerce_state", payload: { lead_id: "lead-1", expected_version: "1.5" } }));
    assertEquals(status, 400);
    assertEquals(body.error, "expected_version inválido.");
    assertEquals(fake.callsTo("rpc:upsert_repasse_commerce_state").length, 0);
  });
});

Deno.test("a stale commerce state version answers 409 state_version_conflict", async () => {
  const options = baseOptions({ rpc: { upsert_repasse_commerce_state: rpcFailure("stale commerce state version: expected 2, current 3") } });
  await withApi(options, async () => {
    const { status, body } = await send(post({ action: "upsert_commerce_state", payload: { lead_id: "lead-1", expected_version: 2 } }));
    assertEquals(status, 409);
    assertEquals(body.code, "state_version_conflict");
  });
});

Deno.test("any other commerce state failure answers 500 commerce_state_update_failed", async () => {
  const options = baseOptions({ rpc: { upsert_repasse_commerce_state: rpcFailure("lead not found") } });
  await withApi(options, async () => {
    const { status, body } = await send(post({ action: "upsert_commerce_state", payload: { lead_id: "lead-1" } }));
    assertEquals(status, 500);
    assertEquals(body.code, "commerce_state_update_failed");
  });
});

// ─── record_ai_turn_event ─────────────────────────────────────────────────────

Deno.test("record_ai_turn_event records the turn telemetry", async () => {
  await withApi(baseOptions({ rpc: { record_ai_turn_event: () => ({ id: "ev-1" }) } }), async (fake) => {
    const { status, body } = await send(post({
      action: "record_ai_turn_event",
      payload: {
        leadId: "lead-1",
        turnId: "turn-9",
        nextAction: "simulate",
        conversationId: "conv-1",
        outcome: "ok",
        durationMs: 1200,
        stageTimings: { router: 300 },
        metadata: { model: "x" },
      },
    }));
    assertEquals(status, 200);
    assertEquals(body, { success: true, event: { id: "ev-1" } });
    assertEquals(rpcArgs(fake, "record_ai_turn_event"), [{
      p_turn_id: "turn-9",
      p_lead_id: "lead-1",
      p_conversation_id: "conv-1",
      p_action: "simulate",
      p_outcome: "ok",
      p_duration_ms: 1200,
      p_stage_timings: { router: 300 },
      p_metadata: { model: "x" },
    }]);
  });
});

Deno.test("record_ai_turn_event fills optional fields with null and empty objects", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({ action: "record_ai_turn_event", payload: { lead_id: "lead-1", turn_id: "t", event_action: "reply" } }));
    assertEquals(rpcArgs(fake, "record_ai_turn_event"), [{
      p_turn_id: "t",
      p_lead_id: "lead-1",
      p_conversation_id: null,
      p_action: "reply",
      p_outcome: null,
      p_duration_ms: null,
      p_stage_timings: {},
      p_metadata: {},
    }]);
  });
});

Deno.test("record_ai_turn_event requires lead, turn and action, and a valid duration", async () => {
  await withApi(baseOptions(), async (fake) => {
    const missing = await send(post({ action: "record_ai_turn_event", payload: { lead_id: "lead-1", turn_id: "t" } }));
    assertEquals(missing.status, 400);
    assertEquals(missing.body.error, "lead_id, turn_id e event_action são obrigatórios.");
    const negative = await send(post({
      action: "record_ai_turn_event",
      payload: { lead_id: "lead-1", turn_id: "t", event_action: "reply", duration_ms: -1 },
    }));
    assertEquals(negative.status, 400);
    assertEquals(negative.body.error, "duration_ms inválido.");
    assertEquals(fake.callsTo("rpc:record_ai_turn_event").length, 0);
  });
});

Deno.test("snake_case wins over camelCase, and event_action over next_action", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({
      action: "record_ai_turn_event",
      payload: {
        lead_id: "lead-snake", leadId: "lead-camel",
        turn_id: "t-snake", turnId: "t-camel",
        eventAction: "camel-action", next_action: "next-snake", nextAction: "next-camel",
        conversation_id: "c-snake", conversationId: "c-camel",
        stage_timings: { a: 1 }, stageTimings: { b: 2 },
      },
    }));
    await send(post({ action: "record_ai_turn_event", payload: { lead_id: "l", turn_id: "t", next_action: "next-snake", nextAction: "next-camel" } }));
    await send(post({
      action: "upsert_commerce_state",
      payload: {
        lead_id: "lead-1",
        commerce_state: { s: 1 }, commerceState: { s: 2 },
        tradein_assessment: { t: 1 }, tradeinAssessment: { t: 2 },
        quote_versions: [1], quoteVersions: [2],
      },
    }));
    const [first, second] = rpcArgs(fake, "record_ai_turn_event") as Record<string, unknown>[];
    assertEquals(first.p_lead_id, "lead-snake");
    assertEquals(first.p_turn_id, "t-snake");
    assertEquals(first.p_action, "camel-action");
    assertEquals(first.p_conversation_id, "c-snake");
    assertEquals(first.p_stage_timings, { a: 1 });
    assertEquals(second.p_action, "next-snake");
    const [commerce] = rpcArgs(fake, "upsert_repasse_commerce_state") as Record<string, unknown>[];
    assertEquals(commerce.p_state, { s: 1 });
    assertEquals(commerce.p_tradein, { t: 1 });
    assertEquals(commerce.p_quotes, [1]);
  });
});

Deno.test("a failed turn event answers 500 ai_turn_event_failed", async () => {
  await withApi(baseOptions({ rpc: { record_ai_turn_event: rpcFailure("boom") } }), async () => {
    const { status, body } = await send(post({ action: "record_ai_turn_event", payload: { lead_id: "l", turn_id: "t", event_action: "a" } }));
    assertEquals(status, 500);
    assertEquals(body.code, "ai_turn_event_failed");
  });
});

// ─── Simple RPC actions ───────────────────────────────────────────────────────

type ActionCase = {
  action: string;
  payload: Json;
  rpc: string;
  args: Json;
  rpcResult: unknown;
  response: Json;
  required: { payload: Json; error: string };
};

const ACTION_CASES: ActionCase[] = [
  {
    action: "update_basic",
    payload: { leadId: "lead-1", name: " Ana ", email: "a@b.c", tags: ["vip"] },
    rpc: "update_lead_basic_data",
    args: { p_lead_id: "lead-1", p_name: "Ana", p_email: "a@b.c", p_tags: ["vip"] },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { name: "Ana" }, error: "lead_id é obrigatório." },
  },
  {
    action: "update_memory",
    payload: { lead_id: "lead-1", summaryShort: "quer 13", summaryOperational: "pediu simulação" },
    rpc: "update_lead_memory",
    args: { p_lead_id: "lead-1", p_summary_short: "quer 13", p_summary_operational: "pediu simulação" },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { summary_short: "x" }, error: "lead_id é obrigatório." },
  },
  {
    action: "update_funnel",
    payload: { lead_id: "lead-1", funnelStage: "negociacao", intent: "compra", reason: "pediu preço", funnelId: "f-1" },
    rpc: "update_lead_funnel",
    args: { p_lead_id: "lead-1", p_funnel_stage: "negociacao", p_intent: "compra", p_reason: "pediu preço", p_funnel_id: "f-1" },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: {}, error: "lead_id é obrigatório." },
  },
  {
    action: "mark_customer",
    payload: { lead_id: "lead-1", customerId: "cust-1" },
    rpc: "mark_lead_as_customer",
    args: { p_lead_id: "lead-1", p_customer_id: "cust-1" },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { customer_id: "c" }, error: "lead_id é obrigatório." },
  },
  {
    action: "move_stage",
    payload: { lead_id: "lead-1", funnel_stage: "fechado", toFunnelId: "f-2", reason: "comprou" },
    rpc: "move_crm_lead_stage",
    args: { p_lead_id: "lead-1", p_to_stage: "fechado", p_to_funnel_id: "f-2", p_changed_by: null, p_notes: "comprou" },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { lead_id: "lead-1" }, error: "lead_id e to_stage são obrigatórios." },
  },
  {
    action: "apply_channel",
    payload: { conversationId: "conv-1", channel_id: "ch-1", reason: "troca" },
    rpc: "crm_apply_channel_to_conversation",
    args: { p_conversation_id: "conv-1", p_channel_id: "ch-1", p_changed_by: null, p_reason: "troca" },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { conversation_id: "conv-1" }, error: "conversation_id e channel_id são obrigatórios." },
  },
  {
    action: "refresh_purchase_metrics",
    payload: { leadId: "lead-1" },
    rpc: "crm_refresh_lead_purchase_metrics",
    args: { p_lead_id: "lead-1" },
    rpcResult: null,
    response: { success: true, leadId: "lead-1" },
    required: { payload: {}, error: "lead_id é obrigatório." },
  },
  {
    action: "add_note",
    payload: { lead_id: "lead-1", content: "ligar amanhã" },
    rpc: "add_lead_note",
    args: { p_lead_id: "lead-1", p_note: "ligar amanhã", p_created_by: null },
    rpcResult: "msg-7",
    response: { success: true, messageId: "msg-7" },
    required: { payload: { lead_id: "lead-1" }, error: "lead_id e note são obrigatórios." },
  },
  {
    action: "bulk_update",
    payload: { storeId: "store-1", filters: { funnel_stage: "novo" }, patch: ["not", "an", "object"] },
    rpc: "bulk_update_leads",
    args: { p_store_id: "store-1", p_filters: { funnel_stage: "novo" }, p_patch: {} },
    rpcResult: "3",
    response: { success: true, updated: 3 },
    required: { payload: {}, error: "store_id é obrigatório." },
  },
  {
    action: "transfer_store",
    payload: { lead_id: "lead-1", toStoreId: "store-2" },
    rpc: "transfer_lead_store",
    args: { p_lead_id: "lead-1", p_to_store_id: "store-2" },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { lead_id: "lead-1" }, error: "lead_id e to_store_id são obrigatórios." },
  },
  {
    action: "set_custom_field",
    payload: { lead_id: "lead-1", fieldId: "cpf" },
    rpc: "set_lead_custom_field",
    args: { p_lead_id: "lead-1", p_field_id: "cpf", p_value: {} },
    rpcResult: { ok: 1 },
    response: { success: true, data: { ok: 1 } },
    required: { payload: { lead_id: "lead-1" }, error: "lead_id e field_id são obrigatórios." },
  },
];

for (const testCase of ACTION_CASES) {
  Deno.test(`${testCase.action} calls ${testCase.rpc} and answers its result`, async () => {
    await withApi(baseOptions({ rpc: { [testCase.rpc]: () => testCase.rpcResult } }), async (fake) => {
      const { status, body } = await send(post({ action: testCase.action, payload: testCase.payload }));
      assertEquals(status, 200);
      assertEquals(body, testCase.response);
      assertEquals(rpcArgs(fake, testCase.rpc), [testCase.args]);
    });
  });

  Deno.test(`${testCase.action} without its required ids answers 400 and calls nothing`, async () => {
    await withApi(baseOptions(), async (fake) => {
      const { status, body } = await send(post({ action: testCase.action, payload: testCase.required.payload }));
      assertEquals(status, 400);
      assertEquals(body.error, testCase.required.error);
      assertEquals(fake.callsTo(`rpc:${testCase.rpc}`).length, 0);
    });
  });

  Deno.test(`${testCase.action} answers 500 when ${testCase.rpc} fails`, async () => {
    await withApi(baseOptions({ rpc: { [testCase.rpc]: rpcFailure("rpc down") } }), async () => {
      const { status, body } = await send(post({ action: testCase.action, payload: testCase.payload }));
      assertEquals(status, 500);
      assert(String(body.error).includes("rpc down"));
    });
  });
}
