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

const compare = (value: unknown, raw: string): number => {
  const numeric = Number(raw);
  if (typeof value === "number" && Number.isFinite(numeric)) return value - numeric;
  return String(value).localeCompare(raw);
};

/** PostgREST operators: eq, neq, is, in, lt, lte, gt, gte. */
const matchesExpression = (row: Row, column: string, expression: string): boolean => {
  const dot = expression.indexOf(".");
  const op = expression.slice(0, dot);
  const raw = expression.slice(dot + 1);
  const value = row[column];
  const present = value !== undefined && value !== null;
  switch (op) {
    case "eq":
      return present && String(value) === raw;
    case "neq":
      return String(value) !== raw;
    case "is":
      return raw === "null" ? !present : String(value) === raw;
    case "in":
      return present &&
        raw.replace(/^\(|\)$/g, "").split(",").map((item) => item.replace(/^"|"$/g, "")).includes(String(value));
    case "lt":
      return present && compare(value, raw) < 0;
    case "lte":
      return present && compare(value, raw) <= 0;
    case "gt":
      return present && compare(value, raw) > 0;
    case "gte":
      return present && compare(value, raw) >= 0;
    default:
      return false;
  }
};

/** `or=(a.op.v,b.op.v)` — flat alternatives only. */
const matchesOr = (row: Row, expression: string): boolean =>
  expression.replace(/^\(|\)$/g, "").split(",").some((clause) => {
    const dot = clause.indexOf(".");
    return matchesExpression(row, clause.slice(0, dot), clause.slice(dot + 1));
  });

const RESERVED_PARAMS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

const restFilters = (url: URL): Record<string, string> => {
  const filters: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    if (!RESERVED_PARAMS.has(key)) filters[key] = value;
  }
  return filters;
};

const matchesFilters = (row: Row, filters: Record<string, string>): boolean =>
  Object.entries(filters).every(([column, expression]) =>
    column === "or" ? matchesOr(row, expression) : matchesExpression(row, column, expression)
  );

const restTable = (request: Request, url: URL, methods: string[]): string | null =>
  methods.includes(request.method) && request.url.startsWith(FAKE_SUPABASE_URL) &&
    url.pathname.startsWith("/rest/v1/") && !url.pathname.startsWith("/rest/v1/rpc/")
    ? url.pathname.slice("/rest/v1/".length)
    : null;

/**
 * Richer PostgREST reads in front of the FakeSupabase fetch: `in`, `or`,
 * `lt/lte/gt/gte` and `count=exact` (also on HEAD), which the base fake
 * reads as "no row". Calls are recorded in `fake.calls`. Call it inside
 * `withFakeSupabase`.
 */
export const installRichSelect = (fake: FakeSupabase): void => {
  const inner = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const table = restTable(request, url, ["GET", "HEAD"]);
    if (!table) return inner(request);

    const filters = restFilters(url);
    fake.calls.push({ method: request.method, url: request.url, target: table, filters, body: null });
    const matched = fake.rows(table).filter((row) => matchesFilters(row, filters));
    const limit = Number(url.searchParams.get("limit"));
    const rows = Number.isFinite(limit) && limit > 0 ? matched.slice(0, limit) : matched;
    const headers = new Headers({ "Content-Type": "application/json" });
    if ((request.headers.get("Prefer") || "").includes("count=exact")) {
      headers.set("Content-Range", rows.length ? `0-${rows.length - 1}/${matched.length}` : `*/${matched.length}`);
    }
    if (request.method === "HEAD") return Promise.resolve(new Response(null, { status: 200, headers }));
    const wantsObject = (request.headers.get("Accept") || "").includes("application/vnd.pgrst.object+json");
    if (wantsObject && rows.length !== 1) {
      return Promise.resolve(json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" }));
    }
    return Promise.resolve(new Response(JSON.stringify(wantsObject ? rows[0] : rows), { status: 200, headers }));
  };
};

/**
 * Adds PostgREST DELETE (eq/in filters, `return=representation`) in front of
 * the FakeSupabase fetch, which answers DELETE with an empty 204 and keeps the
 * rows. Deleted rows leave `fake.tables`; the call is recorded in
 * `fake.calls` in order. Call it inside `withFakeSupabase`.
 */
export const installDeleteSupport = (fake: FakeSupabase): void => {
  const inner = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const table = restTable(request, url, ["DELETE"]);
    if (!table) return inner(request);

    const filters = restFilters(url);
    fake.calls.push({ method: "DELETE", url: request.url, target: table, filters, body: null });
    const rows = fake.rows(table);
    const doomed = rows.filter((row) => matchesFilters(row, filters));
    fake.tables[table] = rows.filter((row) => !doomed.includes(row));
    const wantsRows = (request.headers.get("Prefer") || "").includes("return=representation");
    return Promise.resolve(wantsRows ? json(200, doomed) : new Response(null, { status: 204 }));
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
