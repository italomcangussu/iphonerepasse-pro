// HTTP fixtures that sit beside FakeSupabase (`fake_supabase.ts`) for edge
// functions that authenticate the caller, use Storage or call other edge
// functions. FakeSupabase answers every non-PostgREST call through its
// `external` responder; these builders give that responder the shapes that
// supabase-js expects from GoTrue, Storage and `functions/v1/*`.

import type { ExternalResponder, RecordedCall } from "./fake_supabase.ts";

export const VALID_TOKEN = "valid-user-token";
export const AUTH_USER_ID = "user-1";

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/**
 * Answers GoTrue `GET /auth/v1/user` by the bearer token (only VALID_TOKEN
 * resolves to a user) in front of the FakeSupabase fetch. Call it inside
 * `withFakeSupabase`, which restores the real fetch afterwards. The recorded
 * calls carry no headers, so the gate has to sit before the fake.
 */
export const installAuthGate = (): void => {
  const inner = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (!request.url.includes("/auth/v1/user")) return inner(request);
    const authorized = request.headers.get("Authorization") === `Bearer ${VALID_TOKEN}`;
    return Promise.resolve(
      authorized
        ? json(200, { id: AUTH_USER_ID, aud: "authenticated", role: "authenticated" })
        : json(401, { code: 401, msg: "invalid JWT" }),
    );
  };
};

/**
 * Builds an external responder from ordered `[urlFragment, answer]` routes.
 * The first route whose fragment the URL contains answers; unmatched calls
 * fall through to FakeSupabase's default `200 {}`.
 */
export const routes = (
  table: Array<[string, (call: RecordedCall) => Response]>,
): ExternalResponder =>
(call) => {
  const route = table.find(([fragment]) => call.url.includes(fragment));
  return route ? route[1](call) : null;
};

export const authedRequest = (
  url: string,
  body: unknown,
  token: string | null = VALID_TOKEN,
): Request =>
  new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

export const readJson = async (response: Response): Promise<Record<string, unknown>> => {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { text };
  }
};
