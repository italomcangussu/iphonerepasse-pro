/// <reference lib="deno.ns" />
// The store telemetry (push_sent/push_failed/push_deactivated in
// crm_event_log) is best-effort: a failed insert must not change the answer,
// but it must leave a trail in the console instead of vanishing.
import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";

Deno.env.set("DENO_TEST", "1");
Deno.env.set("PUSH_WORKER_SECRET", "worker-secret");
Deno.env.set("VAPID_PRIVATE_KEY", "private-key");
Deno.env.set("VAPID_PUBLIC_KEY", "public-key");

const { handlePushSend } = await import("./index.ts");

const subscription = {
  id: "sub-1",
  user_id: "user-1",
  endpoint: "https://push.example/1",
  p256dh: "p256dh",
  auth: "auth",
};

/** Subscriptions read and update fine; every crm_event_log insert is refused. */
const clientRefusingTelemetry = () => {
  const thenable = <T>(value: T) => {
    const query = {
      eq: () => query,
      in: () => query,
      contains: () => query,
      then: (resolve: (v: T) => void) => resolve(value),
    };
    return query;
  };
  return {
    from(table: string) {
      if (table === "crm_event_log") {
        return { insert: () => Promise.resolve({ error: { message: "permission denied for crm_event_log" } }) };
      }
      return {
        select: () => thenable({ data: [subscription], error: null }),
        update: () => thenable({ error: null }),
      };
    },
  };
};

const captureWarnings = async (fn: () => Promise<void>): Promise<string[]> => {
  const original = console.warn;
  const warnings: string[] = [];
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(" "));
  };
  try {
    await fn();
  } finally {
    console.warn = original;
  }
  return warnings;
};

Deno.test("push-send warns when its store telemetry cannot be logged and still answers ok", async () => {
  let status = 0;
  const warnings = await captureWarnings(async () => {
    const response = await handlePushSend(
      new Request("http://localhost/push-send", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-worker-secret": "worker-secret" },
        body: JSON.stringify({
          product: "crmplus",
          store_id: "store-1",
          topic: "crm_inbox",
          notification: { title: "Nova mensagem CRM" },
        }),
      }),
      {
        createServiceClient: clientRefusingTelemetry,
        deliverPush: () => Promise.resolve({ status: 201 }),
      },
    );
    status = response.status;
  });
  assertEquals(status, 200);
  assertEquals(warnings.length, 1);
  assertStringIncludes(warnings[0], "[push-send] failed to log push_sent:");
  assertStringIncludes(warnings[0], "permission denied");
});
