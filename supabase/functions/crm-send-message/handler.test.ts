// Behavior tests for crm-send-message: who may send as the AI (service role
// only, and only while the AI still owns the conversation) and the
// conversation/lead/channel scope check that runs before any provider call.
// Runs the handler end-to-end against the in-memory Supabase.

import { assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  type FakeSupabase,
  FAKE_SERVICE_ROLE_KEY,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import {
  authedRequest,
  installAuthGate,
  json,
  readJson,
  routes,
  VALID_TOKEN,
} from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

const URL_ = "https://edge.local/crm-send-message";

const baseOptions = (conversationOverrides: Record<string, unknown> = {}): FakeSupabaseOptions => ({
  tables: {
    user_profiles: [{ id: "user-1", role: "seller" }],
    user_access_roles: [{ user_id: "user-1", display_name: "Ana", email: "ana@loja.test" }],
    crm_conversations: [{
      id: "conv-1",
      store_id: "store-1",
      lead_id: "lead-1",
      channel_id: "ch-1",
      status: "ai_handling",
      ai_enabled: true,
      ...conversationOverrides,
    }],
    crm_leads: [
      { id: "lead-1", store_id: "store-1", phone: "5585999990000", source_channel_id: "ch-1" },
      { id: "lead-2", store_id: "store-1", phone: "5585988880000", source_channel_id: "ch-1" },
      { id: "lead-far", store_id: "store-2", phone: "5585977770000", source_channel_id: "ch-1" },
    ],
    crm_channels: [
      { id: "ch-1", store_id: "store-1", provider: "uazapi", is_active: true, uaz_subdomain: "loja", uaz_instance_token: "tok" },
      { id: "ch-2", store_id: "store-1", provider: "uazapi", is_active: true, uaz_subdomain: "loja", uaz_instance_token: "tok" },
    ],
  },
  external: routes([["uazapi.com", () => json(200, { id: "PROV-1" })]]),
});

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

const jwt = (payload: Record<string, unknown>) => `${base64Url({ alg: "HS256" })}.${base64Url(payload)}.sig`;

const send = async (body: Record<string, unknown>, token: string | null = VALID_TOKEN) => {
  installAuthGate();
  const response = await handler(authedRequest(URL_, { content: "Olá!", ...body }, token));
  return { status: response.status, body: await readJson(response) };
};

const providerCalls = (fake: FakeSupabase) => fake.externalCalls("uazapi.com");

// ─── AI inbound sender ────────────────────────────────────────────────────────

Deno.test("the AI sends with the service role key while the AI owns the conversation", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send({ conversationId: "conv-1", senderType: "ai_inbound" }, FAKE_SERVICE_ROLE_KEY);
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, providerMessageId: "PROV-1" });
    assertEquals(providerCalls(fake).length, 1);
    assertObjectMatch(fake.rows("crm_messages")[0], {
      sender_type: "ai_inbound",
      sender_user_id: null,
      sender_display_name: "IA Core Engine",
      provider_message_id: "PROV-1",
    });
  });
});

Deno.test("a service-role JWT of this project is accepted for the AI sender", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    const token = jwt({ role: "service_role", ref: "fake-supabase" });
    assertEquals((await send({ conversationId: "conv-1", senderType: "ai_inbound" }, token)).status, 200);
  });
});

Deno.test("a JWT of another project, or without the service_role claim, is not the service role", async () => {
  for (const claims of [{ role: "service_role", ref: "other-project" }, { role: "authenticated", ref: "fake-supabase" }]) {
    await withFakeSupabase(baseOptions(), async (fake) => {
      assertEquals((await send({ conversationId: "conv-1", senderType: "ai_inbound" }, jwt(claims))).status, 401);
      assertEquals(providerCalls(fake), []);
    });
  }
});

Deno.test("a human answering before the AI makes the AI reply fail with 409 and send nothing", async () => {
  for (const takeover of [{ status: "human_handling" }, { ai_enabled: false }]) {
    await withFakeSupabase(baseOptions(takeover), async (fake) => {
      const { status, body } = await send({ conversationId: "conv-1", senderType: "ai_inbound" }, FAKE_SERVICE_ROLE_KEY);
      assertEquals(status, 409);
      assertObjectMatch(body, { error: { code: "human_assumed_during_ai_response" } });
      assertEquals(fake.rows("crm_messages"), []);
      assertEquals(providerCalls(fake), []);
    });
  }
});

Deno.test("a logged-in user cannot send as the AI", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send({ conversationId: "conv-1", senderType: "ai_inbound" });
    assertEquals(status, 401);
    assertEquals(body.error, "AI inbound sender requires service role.");
    assertEquals(providerCalls(fake), []);
  });
});

Deno.test("the AI sender requires an explicit conversationId", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await send({ leadId: "lead-1", senderType: "ai_inbound" }, FAKE_SERVICE_ROLE_KEY);
    assertEquals(status, 400);
    assertObjectMatch(body, { error: { code: "ai_inbound_requires_conversation" } });
    assertEquals(providerCalls(fake), []);
  });
});

Deno.test("the service role key does not authenticate a human sender", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    assertEquals((await send({ conversationId: "conv-1" }, FAKE_SERVICE_ROLE_KEY)).status, 401);
    assertEquals(providerCalls(fake), []);
  });
});

Deno.test("a human sender is recorded with the user's display name", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    assertEquals((await send({ conversationId: "conv-1" })).status, 200);
    assertObjectMatch(fake.rows("crm_messages")[0], {
      sender_type: "human",
      sender_user_id: "user-1",
      sender_display_name: "Ana",
    });
  });
});

Deno.test("an unknown senderType is rejected with 422", async () => {
  await withFakeSupabase(baseOptions(), async () => {
    assertEquals((await send({ conversationId: "conv-1", senderType: "bot" })).status, 422);
  });
});

// ─── Conversation scope ───────────────────────────────────────────────────────

for (const [label, body, error] of [
  ["a leadId of another lead", { conversationId: "conv-1", leadId: "lead-2" }, "lead_id informado não pertence à conversa."],
  ["a channelId of another channel", { conversationId: "conv-1", channelId: "ch-2" }, "channelId informado não pertence à conversa."],
] as const) {
  Deno.test(`${label} is refused with 403 before any provider call`, async () => {
    await withFakeSupabase(baseOptions(), async (fake) => {
      const result = await send(body);
      assertEquals(result.status, 403);
      assertEquals(result.body.error, error);
      assertEquals(fake.rows("crm_messages"), []);
      assertEquals(providerCalls(fake), []);
    });
  });
}

Deno.test("a conversation whose lead belongs to another store is refused with 403", async () => {
  await withFakeSupabase(baseOptions({ lead_id: "lead-far" }), async (fake) => {
    const result = await send({ conversationId: "conv-1" });
    assertEquals(result.status, 403);
    assertEquals(result.body.error, "Lead não pertence ao escopo desta conversa.");
    assertEquals(providerCalls(fake), []);
  });
});

Deno.test("matching leadId and channelId pass the scope check and reach the provider", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const result = await send({ conversationId: "conv-1", leadId: "lead-1", channelId: "ch-1" });
    assertEquals(result.status, 200);
    assertEquals(providerCalls(fake).length, 1);
  });
});
