// Behavior tests for send-reservation-whatsapp: the stock screen sends the
// reservation confirmation text to the customer's WhatsApp through the CRM. Runs the handler end-to-end
// against the in-memory Supabase (`_shared/testing/fake_supabase.ts`).

import { assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import { FAKE_SUPABASE_URL, type FakeSupabaseOptions, withFakeSupabase } from "../_shared/testing/fake_supabase.ts";
import {
  authedRequest,
  installAuthGate,
  json,
  readJson,
  routes,
} from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

const URL_ = "https://edge.local/send-reservation-whatsapp";

const channel = (overrides: Record<string, unknown> = {}) => ({
  id: "ch-1",
  store_id: "crm-store",
  provider: "uazapi",
  is_active: true,
  ...overrides,
});

const baseOptions = (overrides: Partial<FakeSupabaseOptions> = {}): FakeSupabaseOptions => ({
  tables: {
    user_profiles: [{ id: "user-1", role: "seller" }],
    crm_channels: [channel()],
    crm_conversations: [{ id: "conv-1", status: "ai_handling", ai_enabled: true }],
    crm_leads: [{ id: "lead-1", conversation_status: "ia_em_atendimento" }],
  },
  rpc: {
    resolve_crm_default_store_id: () => "crm-store",
    upsert_crm_lead: () => "lead-1",
  },
  external: routes([
    ["/functions/v1/crm-send-message", () => json(200, { success: true, conversationId: "conv-1" })],
  ]),
  ...overrides,
});

const reservation = (overrides: Record<string, unknown> = {}) => ({
  phone: "5585999990000",
  storeId: "loja-1",
  content: "Olá Maria, sua reserva do iPhone 13 está confirmada.",
  customerName: "Maria",
  reservationId: "res-1",
  ...overrides,
});

const call = async (body: unknown, token?: string | null) => {
  installAuthGate();
  const response = await handler(authedRequest(URL_, body, token));
  return { status: response.status, body: await readJson(response) };
};

Deno.test("OPTIONS answers the CORS preflight without authentication", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const response = await handler(new Request(URL_, { method: "OPTIONS" }));
    assertEquals(response.status, 200);
    assertEquals(await response.text(), "ok");
    assertEquals(fake.calls.length, 0);
  });
});

Deno.test("a caller without a valid session gets 401 and nothing reaches the CRM", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    for (const token of [null, "forged"]) {
      assertEquals((await call(reservation(), token)).status, 401);
    }
    assertEquals(fake.callsTo("rpc:upsert_crm_lead").length, 0);
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").length, 0);
  });
});

Deno.test("phone, storeId and content are required before touching the CRM", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    for (const missing of ["phone", "storeId", "content"]) {
      const { status, body } = await call(reservation({ [missing]: "   " }));
      assertEquals(status, 400);
      assertEquals(body.error, "phone, storeId e content são obrigatórios.");
    }
    assertEquals(fake.callsTo("crm_channels").length, 0);
  });
});

Deno.test("a message longer than 4000 characters is refused before touching the CRM", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    assertEquals((await call(reservation({ content: "a".repeat(4000) }))).status, 200);
    const { status, body } = await call(reservation({ content: "a".repeat(4001) }));
    assertEquals(status, 400);
    assertEquals(body.error, "Mensagem da reserva excede o limite de caracteres.");
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").length, 1);
  });
});

Deno.test("the channel is looked up for the reservation store or the default CRM store first", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    await call(reservation());
    assertObjectMatch(fake.callsTo("crm_channels", "GET")[0].filters, {
      provider: "eq.uazapi",
      is_active: "eq.true",
      or: "(store_id.eq.loja-1,store_id.eq.crm-store)",
    });
  });
});

Deno.test("without any active uazapi channel it answers 422 and sends nothing", async () => {
  const options = baseOptions();
  options.tables!.crm_channels = [];
  await withFakeSupabase(options, async (fake) => {
    const { status } = await call(reservation());
    assertEquals(status, 422);
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").length, 0);
  });
});

Deno.test("the lead and the message are routed by the channel's CRM store, keeping the reservation store", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await call(reservation({ content: "  Reserva confirmada.  " }));
    assertEquals(status, 200);
    assertObjectMatch(body, { ok: true, crm: { conversationId: "conv-1" } });
    assertObjectMatch(fake.callsTo("rpc:upsert_crm_lead")[0].body as Record<string, unknown>, {
      p_store_id: "crm-store",
      p_phone: "5585999990000",
      p_channel_id: "ch-1",
      p_intent: "reservation",
    });
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").map((c) => c.body), [{
      leadId: "lead-1",
      channelId: "ch-1",
      content: "Reserva confirmada.",
      reservation_store_id: "loja-1",
    }]);
    assertEquals(fake.calls.filter((c) => !c.url.startsWith(FAKE_SUPABASE_URL)), []);
  });
});

Deno.test("after confirming the reservation, the attendance stays human (not the AI)", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    await call(reservation());
    assertObjectMatch(fake.rows("crm_conversations")[0], { status: "human_handling", ai_enabled: false });
    assertObjectMatch(fake.rows("crm_leads")[0], {
      conversation_status: "em_atendimento_humano",
      attendance_owner: "humano_loja",
      last_agent_type: "humano",
    });
  });
});

Deno.test("a crm-send-message failure answers 502 and leaves the attendance untouched", async () => {
  const options = baseOptions({
    external: routes([["/functions/v1/crm-send-message", () => json(500, { error: "provider down" })]]),
  });
  await withFakeSupabase(options, async (fake) => {
    const { status, body } = await call(reservation());
    assertEquals(status, 502);
    assertEquals(body.error, "provider down");
    assertEquals(fake.rows("crm_conversations")[0].status, "ai_handling");
  });
});
