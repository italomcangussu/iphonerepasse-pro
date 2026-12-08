// Behavior tests for send-receipt-whatsapp: the PDV sends the sale receipt PDF
// to the customer's WhatsApp through the CRM. Runs the handler end-to-end
// against the in-memory Supabase (`_shared/testing/fake_supabase.ts`).

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import { FAKE_SUPABASE_URL, type FakeSupabaseOptions, withFakeSupabase } from "../_shared/testing/fake_supabase.ts";
import {
  authedRequest,
  installAuthGate,
  json,
  readJson,
  routes,
} from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

const URL_ = "https://edge.local/send-receipt-whatsapp";
const PDF_BASE64 = btoa("%PDF-1.4 fake");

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
    ["/storage/v1/object/sign/receipts/", () => json(200, { signedURL: "/object/sign/receipts/r.pdf?token=t" })],
    ["/storage/v1/object/receipts/", () => json(200, { Key: "receipts/r.pdf" })],
    ["/functions/v1/crm-send-message", () => json(200, { success: true, conversationId: "conv-1" })],
  ]),
  ...overrides,
});

const receipt = (overrides: Record<string, unknown> = {}) => ({
  phone: "5585999990000",
  pdfBase64: PDF_BASE64,
  storeId: "loja-1",
  saleId: "sale-abcdef",
  saleNumber: 42,
  customerName: "Maria",
  sellerName: "João",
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
      const { status } = await call(receipt(), token);
      assertEquals(status, 401);
    }
    assertEquals(fake.callsTo("rpc:upsert_crm_lead").length, 0);
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").length, 0);
  });
});

Deno.test("a profile that is neither admin nor seller gets 401", async () => {
  const options = baseOptions();
  options.tables!.user_profiles = [{ id: "user-1", role: "viewer" }];
  await withFakeSupabase(options, async () => {
    assertEquals((await call(receipt())).status, 401);
  });
});

Deno.test("phone, pdfBase64 and storeId are required", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    for (const missing of ["phone", "pdfBase64", "storeId"]) {
      const { status, body } = await call(receipt({ [missing]: "" }));
      assertEquals(status, 400);
      assertEquals(body.error, "phone, pdfBase64 e storeId são obrigatórios.");
    }
    assertEquals(fake.callsTo("crm_channels").length, 0);
  });
});

Deno.test("the channel is looked up for the receipt store or the default CRM store first", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    await call(receipt());
    assertObjectMatch(fake.callsTo("crm_channels", "GET")[0].filters, {
      provider: "eq.uazapi",
      is_active: "eq.true",
      or: "(store_id.eq.loja-1,store_id.eq.crm-store)",
    });
  });
});

Deno.test("without any active uazapi channel it answers 422 and sends nothing", async () => {
  const options = baseOptions();
  options.tables!.crm_channels = [channel({ is_active: false })];
  await withFakeSupabase(options, async (fake) => {
    const { status, body } = await call(receipt());
    assertEquals(status, 422);
    assertEquals(body.error, "Nenhum canal WhatsApp ativo configurado para esta loja.");
    assertEquals(fake.externalCalls("/functions/v1/crm-send-message").length, 0);
  });
});

Deno.test("the lead and the message are routed by the channel's CRM store, keeping the receipt store", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await call(receipt());
    assertEquals(status, 200);
    assertObjectMatch(body, { ok: true, crm: { conversationId: "conv-1" } });

    assertObjectMatch(fake.callsTo("rpc:upsert_crm_lead")[0].body as Record<string, unknown>, {
      p_store_id: "crm-store",
      p_phone: "5585999990000",
      p_name: "Maria",
      p_channel_id: "ch-1",
      p_intent: "receipt",
    });

    const sends = fake.externalCalls("/functions/v1/crm-send-message");
    assertEquals(sends.length, 1);
    assertEquals(sends[0].body, {
      leadId: "lead-1",
      channelId: "ch-1",
      content: "Comprovante da venda #42 • Vendedor: João",
      mediaUrl: "http://fake-supabase.local/storage/v1/object/sign/receipts/r.pdf?token=t",
      mediaType: "application/pdf",
      mediaFilename: "comprovante.pdf",
      receipt_store_id: "loja-1",
    });
    // The receipt goes through the CRM, never straight to the WhatsApp provider.
    assertEquals(fake.calls.filter((c) => !c.url.startsWith(FAKE_SUPABASE_URL)), []);
  });
});

Deno.test("after sending, the attendance stays human (not the AI)", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    await call(receipt());
    assertObjectMatch(fake.rows("crm_conversations")[0], { status: "human_handling", ai_enabled: false });
    assertObjectMatch(fake.rows("crm_leads")[0], {
      conversation_status: "em_atendimento_humano",
      attendance_owner: "humano_loja",
      last_agent_type: "humano",
    });
  });
});

Deno.test("a jsPDF data URI with filename metadata is uploaded as the decoded PDF", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const dataUri = `data:application/pdf;filename=generated.pdf;base64,${PDF_BASE64}`;
    const { status } = await call(receipt({ pdfBase64: dataUri }));
    assertEquals(status, 200);
    const upload = fake.externalCalls("/storage/v1/object/receipts/")[0];
    assert(upload.url.endsWith("/receipts/loja-1/sale-abcdef.pdf"));
  });
});

Deno.test("a data URI without base64 payload answers 400 before uploading", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await call(receipt({ pdfBase64: "data:application/pdf;base64," }));
    assertEquals(status, 400);
    assertEquals(body.error, "PDF inválido: payload base64 ausente.");
    assertEquals(fake.externalCalls("/storage/v1/object/receipts/").length, 0);
  });
});

Deno.test("a crm-send-message failure answers 502 and leaves the attendance untouched", async () => {
  const options = baseOptions({
    external: routes([
      ["/storage/v1/object/sign/receipts/", () => json(200, { signedURL: "/object/sign/receipts/r.pdf?token=t" })],
      ["/functions/v1/crm-send-message", () => json(500, { error: "provider down" })],
    ]),
  });
  await withFakeSupabase(options, async (fake) => {
    const { status, body } = await call(receipt());
    assertEquals(status, 502);
    assertEquals(body.error, "provider down");
    assertEquals(fake.rows("crm_conversations")[0].status, "ai_handling");
  });
});
