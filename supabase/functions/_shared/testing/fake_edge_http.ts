// HTTP fixtures that sit beside FakeSupabase (`fake_supabase.ts`) for edge
// functions that authenticate the caller, use Storage or call other edge
// functions. FakeSupabase answers every non-PostgREST call through its
// `external` responder; these builders give that responder the shapes that
// supabase-js expects from GoTrue, Storage and `functions/v1/*`.

import {
  type ExternalResponder,
  FAKE_SUPABASE_URL,
  type FakeSupabase,
  type RecordedCall,
} from "./fake_supabase.ts";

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

type Row = Record<string, unknown>;

const matchesDeleteFilter = (row: Row, column: string, expression: string): boolean => {
  const dot = expression.indexOf(".");
  const op = expression.slice(0, dot);
  const raw = expression.slice(dot + 1);
  const value = row[column];
  if (op === "eq") return value !== undefined && value !== null && String(value) === raw;
  if (op === "in") {
    const list = raw.replace(/^\(|\)$/g, "").split(",").map((item) => item.replace(/^"|"$/g, ""));
    return value !== undefined && value !== null && list.includes(String(value));
  }
  return false;
};

/**
 * Adds PostgREST DELETE (eq/in filters, `return=representation`) in front of
 * the FakeSupabase fetch, which answers DELETE with an empty 204 and keeps the
 * rows. Deleted rows leave `fake.tables`; the call is recorded in
 * `fake.calls` in order. Call it inside `withFakeSupabase`.
 */
export const installDeleteSupport = (fake: FakeSupabase): void => {
  const inner = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const isRestDelete = request.method === "DELETE" &&
      request.url.startsWith(FAKE_SUPABASE_URL) && url.pathname.startsWith("/rest/v1/");
    if (!isRestDelete) return inner(request);

    const table = url.pathname.slice("/rest/v1/".length);
    const filters: Record<string, string> = {};
    for (const [key, value] of url.searchParams.entries()) {
      if (key !== "select") filters[key] = value;
    }
    fake.calls.push({ method: "DELETE", url: request.url, target: table, filters, body: null });
    const rows = fake.tables[table] ?? [];
    const doomed = rows.filter((row) =>
      Object.entries(filters).every(([column, expression]) => matchesDeleteFilter(row, column, expression))
    );
    fake.tables[table] = rows.filter((row) => !doomed.includes(row));
    const wantsRows = (request.headers.get("Prefer") || "").includes("return=representation");
    return wantsRows ? json(200, doomed) : new Response(null, { status: 204 });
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
