import { assertEquals } from "jsr:@std/assert@1";
import { buildMessageUpdatePatch } from "./status_events.ts";

const NOW = "2026-12-08T12:00:00.000Z";
const EARLIER = "2026-12-08T11:00:00.000Z";

const update = (data: Record<string, unknown>) => ({
  EventType: "messages_update",
  data: { id: "OUT-1", ...data },
});

Deno.test("a delivery receipt stamps delivered_at once", () => {
  const body = update({ status: "delivered" });
  assertEquals(buildMessageUpdatePatch(body, { delivered_at: null }, NOW), {
    patch: { webhook_payload: body, status: "delivered", delivered_at: NOW },
    operation: "status",
    status: "delivered",
  });
  assertEquals(
    buildMessageUpdatePatch(body, { delivered_at: EARLIER }, NOW).patch,
    { webhook_payload: body, status: "delivered" },
  );
});

Deno.test("a read receipt fills only the timestamps still missing", () => {
  const body = update({ status: "read" });
  assertEquals(
    buildMessageUpdatePatch(body, { delivered_at: null, read_at: null }, NOW)
      .patch,
    { webhook_payload: body, status: "read", delivered_at: NOW, read_at: NOW },
  );
  assertEquals(
    buildMessageUpdatePatch(body, { delivered_at: EARLIER, read_at: null }, NOW)
      .patch,
    { webhook_payload: body, status: "read", read_at: NOW },
  );
});

Deno.test("a delete for everyone blanks content and media", () => {
  const body = update({ type: "revoke" });
  const result = buildMessageUpdatePatch(body, {}, NOW);
  assertEquals(result.operation, "deleted");
  assertEquals(result.patch, {
    webhook_payload: body,
    content: "[Mensagem apagada para todos]",
    media_url: null,
    media_type: null,
  });
});

Deno.test("an edit replaces the content", () => {
  const body = update({ editedMessage: { conversation: "Temos sim, 128GB!" } });
  const result = buildMessageUpdatePatch(body, {}, NOW);
  assertEquals(result.operation, "edited");
  assertEquals(result.patch, {
    webhook_payload: body,
    content: "Temos sim, 128GB!",
  });
});

Deno.test("an update with nothing recognizable keeps only the payload", () => {
  const body = update({});
  assertEquals(buildMessageUpdatePatch(body, {}, NOW), {
    patch: { webhook_payload: body },
    operation: "status",
    status: null,
  });
});
