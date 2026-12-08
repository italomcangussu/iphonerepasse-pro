// Behavior tests for crm-instagram-webhook-receiver's inbound media: an
// Instagram attachment is downloaded and re-hosted in the CRM bucket, and the
// CRM copy (not the expiring Instagram CDN link) is what the message row, the
// audit event and the AI dispatch carry. Runs the handler end-to-end against
// the in-memory Supabase (`_shared/testing/fake_supabase.ts`).

import { assert, assertEquals, assertObjectMatch } from "jsr:@std/assert@1";
import {
  FAKE_SUPABASE_URL,
  type FakeSupabaseOptions,
  withFakeSupabase,
} from "../_shared/testing/fake_supabase.ts";
import { json, readJson, routes } from "../_shared/testing/fake_edge_http.ts";
import { handler } from "./index.ts";

const CDN_URL = "https://cdn.instagram.test/v/t51/photo.jpg?oh=expiring";
const N8N_URL = "https://n8n.example.test/webhook/bia";
const CRM_COPY = `${FAKE_SUPABASE_URL}/storage/v1/object/public/crm-media/messages/store-1/conv-1/mid-1.jpg`;

const image = () =>
  new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), {
    status: 200,
    headers: { "Content-Type": "image/jpeg" },
  });

const baseOptions = (cdn: () => Response = image): FakeSupabaseOptions => ({
  tables: {
    crm_channels: [{
      id: "ch-ig",
      store_id: "store-1",
      provider: "instagram_official",
      is_active: true,
      webhook_secret: "s3cret",
      instagram_ig_user_id: "ig-account",
      ai_resume_webhook_url: N8N_URL,
    }],
    crm_conversations: [{
      id: "conv-1",
      store_id: "store-1",
      lead_id: "lead-1",
      channel_id: "ch-ig",
      status: "ai_handling",
      ai_enabled: true,
    }],
  },
  uniques: { crm_messages: [["provider_message_id"]] },
  rpc: { crm_upsert_lead_by_identity_rpc: () => "lead-1" },
  external: routes([
    ["cdn.instagram.test", cdn],
    ["/storage/v1/object/crm-media/", () => json(200, { Key: "crm-media/x" })],
    [N8N_URL, () => json(200, { ok: true })],
  ]),
});

const attachmentEvent = (attachment: Record<string, unknown>, message: Record<string, unknown> = {}) => ({
  object: "instagram",
  entry: [{
    id: "ig-account",
    messaging: [{
      sender: { id: "igsid-1", username: "maria" },
      message: { mid: "mid-1", attachments: [attachment], ...message },
    }],
  }],
});

const post = async (body: unknown) => {
  const response = await handler(
    new Request("https://edge.local/crm-instagram-webhook-receiver", {
      method: "POST",
      headers: { "x-webhook-secret": "s3cret" },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: await readJson(response) };
};

Deno.test("an inbound image is re-hosted in the CRM bucket and stored as the message media", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    const { status, body } = await post(attachmentEvent({ type: "image", payload: { url: CDN_URL } }));
    assertEquals(status, 200);
    assertObjectMatch(body, { success: true, processed: 1 });

    assertEquals(fake.externalCalls("cdn.instagram.test").length, 1);
    const upload = fake.externalCalls("/storage/v1/object/crm-media/")[0];
    assert(upload.url.endsWith("/crm-media/messages/store-1/conv-1/mid-1.jpg"), upload.url);

    const [message] = fake.rows("crm_messages");
    assertObjectMatch(message, {
      media_url: CRM_COPY,
      media_type: "image/jpeg",
      content: "Mídia recebida pelo Instagram.",
      provider_message_id: "mid-1",
      direction: "inbound",
      sender_type: "customer",
    });
  });
});

Deno.test("the audit event and the AI dispatch carry the CRM copy of the media", async () => {
  await withFakeSupabase(baseOptions(), async (fake) => {
    await post(attachmentEvent({ type: "image", payload: { url: CDN_URL } }));

    const inbound = fake.rows("crm_event_log").find((row) => row.event_type === "crm_instagram_inbound_message");
    assertObjectMatch(inbound!.payload as Record<string, unknown>, {
      media_url: CRM_COPY,
      media_type: "image/jpeg",
      media_download_error: null,
    });

    const [dispatch] = fake.externalCalls(N8N_URL);
    const sent = dispatch.body as Record<string, unknown>;
    assertObjectMatch(sent, { media: { URL: CRM_COPY }, body: { mediaType: "image/jpeg" } });
  });
});

Deno.test("the attachment URL is found in the attachment itself or in the message fields", async () => {
  for (const [attachment, message] of [
    [{ type: "image", url: CDN_URL }, {}],
    [{ type: "image" }, { media_url: CDN_URL }],
  ] as const) {
    await withFakeSupabase(baseOptions(), async (fake) => {
      await post(attachmentEvent(attachment, message));
      assertEquals(fake.rows("crm_messages")[0].media_url, CRM_COPY);
    });
  }
});

Deno.test("a media download failure keeps the message, drops the media link and records the error", async () => {
  await withFakeSupabase(baseOptions(() => new Response("gone", { status: 404 })), async (fake) => {
    const { status } = await post(attachmentEvent({ type: "image", payload: { url: CDN_URL } }));
    assertEquals(status, 200);
    const [message] = fake.rows("crm_messages");
    assertEquals(message.media_url, null);
    assertEquals(message.media_type, "image");
    assertObjectMatch(message.webhook_payload as Record<string, unknown>, {
      media_download_error: "provider_media_fetch_failed:404",
    });
    assertEquals(fake.externalCalls("/storage/v1/object/crm-media/"), []);
  });
});
