// Characterization tests for crm-simulator-quote (the n8n "Simulador" node).
//
// They run `handler` end-to-end against the in-memory Supabase
// (`_shared/testing/fake_supabase.ts`) and pin the quote TODAY: auth, the
// tenant-scoped rules it loads, stock checks, trade-in and entries, card
// installments, the single vs multi-quote shapes and payment revisions.
// The "Gerado em" line of messageText reads the clock, so no test asserts it.

import { assert, assertEquals, assertObjectMatch, assertStringIncludes } from "jsr:@std/assert@1";
import {
  FAKE_SUPABASE_URL,
  type FakeSupabase,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { PRIMARY_TENANT_ID } from "../_shared/tenant.ts";
import { handler } from "./index.ts";

type Json = Record<string, unknown>;
type JsonList = Json[];

const N8N_KEY = "n8n-test-key";
const ENDPOINT = "https://edge.local/crm-simulator-quote";
const TENANT = PRIMARY_TENANT_ID;

const post = (body: unknown, headers: Record<string, string> = { "x-api-key": N8N_KEY }): Request =>
  new Request(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const send = async (request: Request): Promise<{ status: number; body: Json }> => {
  const response = await handler(request);
  const text = await response.text();
  return { status: response.status, body: text.startsWith("{") ? JSON.parse(text) : { text } };
};

const signedInUser = (call: { url: string }): Response | null =>
  call.url.startsWith(`${FAKE_SUPABASE_URL}/auth/v1/user`)
    ? new Response(JSON.stringify({ id: "user-1", aud: "authenticated" }), { status: 200 })
    : null;

const stockItem = (overrides: Json = {}): Json => ({
  id: "stk-1",
  tenant_id: TENANT,
  model: "iPhone 15",
  capacity: "128GB",
  color: "Preto",
  sell_price: 5000,
  status: "Disponível",
  ...overrides,
});

const baseOptions = (overrides: Partial<FakeSupabaseOptions> = {}): FakeSupabaseOptions => ({
  tables: {
    user_profiles: [{ id: "user-1", role: "seller" }],
    stock_items: [
      stockItem(),
      stockItem({ id: "stk-2", model: "iPhone 14", sell_price: 4000, status: "Reservado" }),
      stockItem({ id: "stk-sold", status: "Vendido" }),
    ],
    simulator_trade_in_values: [
      { id: "v-1", tenant_id: TENANT, is_active: true, model: "iPhone 11", capacity: "128gb ", base_value: 1500 },
    ],
    simulator_trade_in_adjustments: [
      { id: "adj-bat", tenant_id: TENANT, is_active: true, model: "iPhone 11", capacity: null, label: "Bateria < 80%", amount_delta: -200 },
      { id: "adj-other", tenant_id: TENANT, is_active: true, model: "iPhone 12", capacity: null, label: "Outro", amount_delta: -50 },
    ],
  },
  external: signedInUser,
  ...overrides,
});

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

const fromStock = (stockItemId: string) => ({ desiredDevice: { stockItemId } });
const tradeIn11 = { model: "iPhone 11", capacity: "128", color: "Branco" };

// ─── Gate ─────────────────────────────────────────────────────────────────────

Deno.test("only POST is served (OPTIONS answers the preflight)", async () => {
  await withApi(baseOptions(), async () => {
    assertEquals((await send(new Request(ENDPOINT, { method: "OPTIONS" }))).status, 200);
    const { status, body } = await send(new Request(ENDPOINT));
    assertEquals(status, 405);
    assertEquals(body.code, "method_not_allowed");
  });
});

Deno.test("without x-api-key or bearer the quote is refused with 401", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { status, body } = await send(post({ cardBrand: "visa", ...fromStock("stk-1") }, {}));
    assertEquals(status, 401);
    assertEquals(body, { success: false, code: "unauthorized", error: "Unauthorized. Use x-api-key ou Bearer válido." });
    assertEquals(fake.callsTo("stock_items").length, 0);
  });
});

Deno.test("a signed-in CRM user can quote with a bearer token", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ cardBrand: "visa", ...fromStock("stk-1") }, { Authorization: "Bearer t" }));
    assertEquals(status, 200);
    assertEquals(body.success, true);
  });
});

Deno.test("an unparseable body or a missing card brand answers 400", async () => {
  await withApi(baseOptions(), async () => {
    assertEquals((await send(post("{x"))).body.code, "invalid_json");
    assertEquals((await send(post(fromStock("stk-1")))).body.code, "card_brand_invalid");
  });
});

// ─── Rules loaded ─────────────────────────────────────────────────────────────

Deno.test("trade-in values, adjustments and card fees are read active and from the device's tenant", async () => {
  await withApi(baseOptions(), async (fake) => {
    await send(post({ cardBrand: "visa", ...fromStock("stk-1") }));
    assertEquals(fake.callsTo("simulator_trade_in_values", "GET")[0].filters, { is_active: "eq.true", tenant_id: `eq.${TENANT}` });
    assertEquals(fake.callsTo("simulator_trade_in_adjustments", "GET")[0].filters, { is_active: "eq.true", tenant_id: `eq.${TENANT}` });
    assertEquals(fake.callsTo("card_fee_settings", "GET")[0].filters, { id: "eq.default", tenant_id: `eq.${TENANT}` });
  });
});

Deno.test("card fee settings override the default rates", async () => {
  const options = baseOptions();
  options.tables!.card_fee_settings = [{ id: "default", tenant_id: TENANT, visa_master_rates: [10], other_rates: [] }];
  await withApi(options, async () => {
    const { body } = await send(post({ cardBrand: "visa", ...fromStock("stk-1") }));
    const [first, second] = body.installments as JsonList;
    assertEquals(first, { netAmount: 5000, customerAmount: 5555.56, feeAmount: 555.56, feeRate: 10, installments: 1, installmentAmount: 5555.56 });
    assertEquals(second.feeRate, 4.09);
  });
});

// ─── Single quote ─────────────────────────────────────────────────────────────

Deno.test("a stock quote with trade-in, adjustment and entry keeps the legacy single shape", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({
      cardBrand: "Mastercard",
      ...fromStock("stk-1"),
      tradeIn: { ...tradeIn11, selectedAdjustmentIds: ["adj-bat"] },
      entries: [{ type: "Pix", amount: 500 }],
    }));
    assertEquals(status, 200);
    assertEquals(Object.keys(body).sort(), ["installments", "messageText", "paymentRevision", "simulationMode", "success", "summary"]);
    assertEquals(body.simulationMode, "single");
    assertEquals(body.paymentRevision, null);
    const summary = body.summary as Json;
    assertObjectMatch(summary, {
      slot: 1,
      desiredDeviceLabel: "iPhone 15 128GB Preto",
      desiredDevicePrice: 5000,
      tradeInLabel: "iPhone 11 128 Branco",
      tradeInBaseValue: 1500,
      tradeInAdjustmentsTotal: -200,
      tradeInReceivedValue: 1300,
      entriesTotal: 500,
      cardNetAmount: 3200,
      reservationHintAmount: 250,
      cardBrand: "visa_master",
      cardBrandLabel: "Visa / Master",
      entries: [{ type: "Pix", amount: 500 }],
    });
    assertEquals((summary.appliedAdjustments as JsonList).map((item) => item.id), ["adj-bat"]);
    assertEquals((summary.installmentOptions as JsonList).map((item) => item.installments), [1, 6, 12, 18]);
    const installments = body.installments as JsonList;
    assertEquals(installments.length, 18);
    assertEquals(installments[0], { netAmount: 3200, customerAmount: 3298.63, feeAmount: 98.63, feeRate: 2.99, installments: 1, installmentAmount: 3298.63 });
    assertEquals(installments[17], { netAmount: 3200, customerAmount: 3781.17, feeAmount: 581.17, feeRate: 15.37, installments: 18, installmentAmount: 210.07 });
  });
});

Deno.test("the message text lists device, trade-in, entries, balance and installments", async () => {
  await withApi(baseOptions(), async () => {
    const { body } = await send(post({
      cardBrand: "visa",
      ...fromStock("stk-1"),
      tradeIn: { ...tradeIn11, selectedAdjustmentIds: ["adj-bat"] },
      entries: [{ type: "Pix", amount: 500 }],
    }));
    const text = String(body.messageText);
    const lines = text.split("\n");
    assertEquals(lines.slice(0, 13), [
      "📱 iPhone 15 128GB Preto R$ 5.000,00",
      "",
      "📲 iPhone 11 128 Branco R$ 1.300,00",
      "Bateria < 80%: -R$ 200,00",
      "Reserva/sinal opcional: R$ 250,00 via Pix",
      "",
      "Entradas:",
      "Pix: R$ 500,00",
      "",
      "Resta a pagar R$ 3.200,00",
      "",
      "💳 *Simulação de Parcelamento*",
      "",
    ]);
    assertStringIncludes(text, "🏷️ Bandeira: *Visa / Master*");
    assertStringIncludes(text, "🔹 *1x*\n💸 Parcela: R$ 3.298,63\n🧾 Total: R$ 3.298,63\n────────");
    assertStringIncludes(text, "🔹 *18x*\n💸 Parcela: R$ 210,07\n🧾 Total: R$ 3.781,17\n\n🗓️ Gerado em: ");
  });
});

Deno.test("without trade-in nor entries the whole price goes to the card", async () => {
  await withApi(baseOptions(), async () => {
    const { body } = await send(post({ cardBrand: "elo", ...fromStock("stk-1") }));
    assertObjectMatch(body.summary as Json, {
      tradeInLabel: "",
      tradeInReceivedValue: 0,
      entriesTotal: 0,
      cardNetAmount: 5000,
      cardBrand: "outras",
      cardBrandLabel: "Outras",
    });
    assertEquals((body.installments as JsonList)[0].feeRate, 3.99);
    assert(!String(body.messageText).includes("📲"));
    assert(!String(body.messageText).includes("Entradas:"));
  });
});

Deno.test("a manual device and a manual trade-in value need no stock nor rule lookup beyond the rules", async () => {
  await withApi(baseOptions(), async (fake) => {
    const { body } = await send(post({
      card_brand: "visa",
      desired_device: { manual: { description: "iPhone 16 Pro", price: "7000" } },
      trade_in: { ...tradeIn11, manual_received_value: "2000" },
    }));
    assertObjectMatch(body.summary as Json, {
      desiredDeviceLabel: "iPhone 16 Pro",
      desiredDevicePrice: 7000,
      tradeInBaseValue: 1500,
      tradeInReceivedValue: 2000,
      cardNetAmount: 5000,
    });
    assertEquals(fake.callsTo("stock_items").length, 0);
  });
});

Deno.test("the trade-in rule matches with or without the iPhone prefix and the GB unit", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ cardBrand: "visa", ...fromStock("stk-1"), tradeIn: { model: " 11 ", capacity: "128 GB" } }));
    assertEquals(status, 200);
    assertEquals((body.summary as Json).tradeInBaseValue, 1500);
  });
});

Deno.test("a reserved stock item can be quoted", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ cardBrand: "visa", ...fromStock("stk-2") }));
    assertEquals(status, 200);
    assertEquals((body.summary as Json).desiredDevicePrice, 4000);
  });
});

type FailureCase = { name: string; body: Json; status: number; code: string };

const FAILURES: FailureCase[] = [
  { name: "a sold stock item", body: fromStock("stk-sold"), status: 400, code: "stock_unavailable" },
  { name: "an unknown stock item", body: fromStock("nope"), status: 404, code: "stock_not_found" },
  { name: "no device", body: {}, status: 400, code: "desired_device_invalid" },
  { name: "a trade-in without capacity", body: { ...fromStock("stk-1"), tradeIn: { model: "iPhone 11" } }, status: 400, code: "trade_in_invalid" },
  { name: "a trade-in without a value rule", body: { ...fromStock("stk-1"), tradeIn: { model: "iPhone 8", capacity: "64" } }, status: 400, code: "trade_in_value_not_found" },
  {
    name: "an adjustment of another model",
    body: { ...fromStock("stk-1"), tradeIn: { ...tradeIn11, selectedAdjustmentIds: ["adj-other"] } },
    status: 400,
    code: "adjustment_invalid",
  },
  { name: "a negative entry", body: { ...fromStock("stk-1"), entries: [{ amount: -1 }] }, status: 400, code: "entry_invalid" },
  { name: "entries above the price", body: { ...fromStock("stk-1"), entries: [{ amount: 6000 }] }, status: 400, code: "entries_exceed_balance" },
];

for (const failure of FAILURES) {
  Deno.test(`a single quote with ${failure.name} answers ${failure.status} ${failure.code}`, async () => {
    await withApi(baseOptions(), async () => {
      const { status, body } = await send(post({ cardBrand: "visa", ...failure.body }));
      assertEquals(status, failure.status);
      assertEquals(body.success, false);
      assertEquals(body.code, failure.code);
    });
  });
}

// ─── Multi-quote ──────────────────────────────────────────────────────────────

Deno.test("two quotes default to a comparison with one message per option", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ cardBrand: "visa", quotes: [fromStock("stk-1"), fromStock("stk-2")] }));
    assertEquals(status, 200);
    assertEquals(body.simulationMode, "comparison");
    assertEquals(body.partial, false);
    assertEquals(body.combinedSummary, {
      simulationMode: "comparison",
      quoteCount: 2,
      requestedQuoteCount: 2,
      cardBrand: "visa_master",
      cardBrandLabel: "Visa / Master",
      partial: false,
      totalCardNetAmount: null,
    });
    const quotes = body.quotes as JsonList;
    assertEquals(quotes.map((quote) => quote.slot), [1, 2]);
    const text = String(body.messageText);
    assert(text.startsWith("*Comparativo 1*\n📱 iPhone 15 128GB Preto"));
    assertStringIncludes(text, "\n\n====================\n\n*Comparativo 2*\n📱 iPhone 14 128GB Preto");
  });
});

Deno.test("a bundle sums the card balance of every quote", async () => {
  await withApi(baseOptions(), async () => {
    const { body } = await send(post({ cardBrand: "visa", simulation_mode: "compra_conjunta", quotes: [fromStock("stk-1"), fromStock("stk-2")] }));
    assertEquals(body.simulationMode, "bundle");
    assertEquals((body.combinedSummary as Json).totalCardNetAmount, 9000);
    assert(String(body.messageText).startsWith("*Opção 1*"));
  });
});

Deno.test("one failing slot gives a partial result with the failure listed", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ cardBrand: "visa", quotes: [fromStock("stk-sold"), { ...fromStock("stk-1"), slot: 7 }] }));
    assertEquals(status, 200);
    assertEquals(body.partial, true);
    const [failed, ok] = body.quotes as JsonList;
    assertEquals(failed, { slot: 1, success: false, code: "stock_unavailable", error: "Aparelho de estoque fora de Disponível ou Reservado.", status: 400 });
    assertEquals(ok.slot, 7);
    assertObjectMatch(body.combinedSummary as Json, { quoteCount: 1, requestedQuoteCount: 2, partial: true });
    assert(String(body.messageText).startsWith("📱 iPhone 15"));
  });
});

Deno.test("when every slot fails the first failure is the answer", async () => {
  await withApi(baseOptions(), async () => {
    const { status, body } = await send(post({ cardBrand: "visa", quotes: [fromStock("nope"), fromStock("stk-sold")] }));
    assertEquals(status, 404);
    assertEquals(body.code, "stock_not_found");
    assertEquals((body.quotes as JsonList).length, 2);
  });
});

Deno.test("more than two quotes or an empty list are refused", async () => {
  await withApi(baseOptions(), async () => {
    const many = await send(post({ cardBrand: "visa", quotes: [fromStock("stk-1"), fromStock("stk-1"), fromStock("stk-2")] }));
    assertEquals(many.status, 400);
    assertEquals(many.body.code, "too_many_quotes");
    const none = await send(post({ cardBrand: "visa", quotes: [] }));
    assertEquals(none.body.code, "quotes_empty");
  });
});

// ─── Payment revision ─────────────────────────────────────────────────────────

const revise = (paymentRevision: Json, extra: Json = {}) =>
  post({ cardBrand: "visa", ...fromStock("stk-1"), paymentRevision, ...extra });

Deno.test("two cards of the same group split the taxed total of the chosen installment", async () => {
  await withApi(baseOptions(), async () => {
    // 5000 net at 12x visa (10.9%) = 5611.67 with fee.
    const { status, body } = await send(revise({
      installments: 12,
      amountMode: "taxed_total",
      cards: [{ brand: "visa", amount: 3000 }, { brand: "master", amount: 2611.67 }],
    }));
    assertEquals(status, 200);
    assertEquals(body.paymentRevision, {
      kind: "same_group",
      amountMode: "taxed_total",
      installments: 12,
      netAmount: 5000,
      taxedTotal: 5611.67,
      feeAmount: 611.67,
      cards: [
        { brand: "visa", group: "visa_master", amount: 3000, total: 3000, installmentAmount: 250 },
        { brand: "master", group: "visa_master", amount: 2611.67, total: 2611.67, installmentAmount: 217.64 },
      ],
    });
  });
});

Deno.test("cards of different groups split the net amount and each pays its own fee", async () => {
  await withApi(baseOptions(), async () => {
    const { body } = await send(revise({
      installments: 1,
      cards: [{ brand: "visa", amount: 3000 }, { brand: "elo", amount: 2000 }],
    }));
    assertEquals(body.paymentRevision, {
      kind: "mixed_group",
      amountMode: "net",
      installments: 1,
      netAmount: 5000,
      taxedTotal: 5175.58,
      feeAmount: 175.58,
      cards: [
        { brand: "visa", group: "visa_master", amount: 3000, netAmount: 3000, feeRate: 2.99, feeAmount: 92.46, total: 3092.46, installmentAmount: 3092.46 },
        { brand: "elo", group: "outras", amount: 2000, netAmount: 2000, feeRate: 3.99, feeAmount: 83.12, total: 2083.12, installmentAmount: 2083.12 },
      ],
    });
  });
});

const REVISION_FAILURES: Array<{ name: string; revision: Json; code: string }> = [
  { name: "no card", revision: { installments: 1, cards: [] }, code: "cards_empty" },
  { name: "three cards", revision: { installments: 1, cards: [{ brand: "visa", amount: 1 }, { brand: "visa", amount: 1 }, { brand: "elo", amount: 1 }] }, code: "too_many_cards" },
  { name: "a card without value", revision: { installments: 1, cards: [{ brand: "visa", amount: 0 }] }, code: "card_allocation_invalid" },
  { name: "same group in net mode", revision: { installments: 1, cards: [{ brand: "visa", amount: 5000 }] }, code: "amount_mode_invalid" },
  { name: "same group not closing the taxed total", revision: { installments: 1, amountMode: "taxed_total", cards: [{ brand: "visa", amount: 5000 }] }, code: "allocation_total_mismatch" },
  { name: "mixed groups in taxed mode", revision: { installments: 1, amountMode: "taxed_total", cards: [{ brand: "visa", amount: 1 }, { brand: "elo", amount: 1 }] }, code: "amount_mode_invalid" },
  { name: "mixed groups not closing the net amount", revision: { installments: 1, cards: [{ brand: "visa", amount: 1 }, { brand: "elo", amount: 1 }] }, code: "allocation_total_mismatch" },
];

for (const failure of REVISION_FAILURES) {
  Deno.test(`a payment revision with ${failure.name} answers 400 ${failure.code}`, async () => {
    await withApi(baseOptions(), async () => {
      const { status, body } = await send(revise(failure.revision));
      assertEquals(status, 400);
      assertEquals(body.code, failure.code);
    });
  });
}

Deno.test("in a multi-quote the revision applies to quoteSlot and failures keep the quotes", async () => {
  await withApi(baseOptions(), async () => {
    const ok = await send(post({
      cardBrand: "visa",
      quotes: [fromStock("stk-1"), fromStock("stk-2")],
      payment_revision: { quoteSlot: 2, installments: 1, cards: [{ brand: "visa", amount: 2000 }, { brand: "elo", amount: 2000 }] },
    }));
    assertEquals((ok.body.paymentRevision as Json).netAmount, 4000);
    const bad = await send(post({
      cardBrand: "visa",
      quotes: [fromStock("stk-1"), fromStock("stk-2")],
      paymentRevision: { installments: 1, cards: [] },
    }));
    assertEquals(bad.status, 400);
    assertEquals(bad.body.code, "cards_empty");
    assertEquals((bad.body.quotes as JsonList).length, 2);
  });
});
