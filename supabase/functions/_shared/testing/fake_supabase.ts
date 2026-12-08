// Fake Supabase backend for Deno characterization tests of edge functions.
//
// Edge functions talk to Postgres (PostgREST), other edge functions and third
// parties only through `fetch`. This fake replaces `globalThis.fetch` with an
// in-memory PostgREST (tables, filters, unique constraints, RPCs) plus a
// recorder for every outgoing HTTP call, so a handler can run end-to-end
// without a real database and the test asserts on what it wrote and called.
//
// Only the PostgREST surface the handlers use is implemented: select with
// eq/is filters and limit, insert (with unique violations as 23505),
// update (PATCH) and rpc. Anything else returns an empty success.

type Row = Record<string, unknown>;

export const FAKE_SUPABASE_URL = "http://fake-supabase.local";
export const FAKE_SERVICE_ROLE_KEY = "fake-service-role-key";

export interface RecordedCall {
  method: string;
  url: string;
  /** PostgREST table name, or `rpc:<name>`, or null for non-database calls. */
  target: string | null;
  filters: Record<string, string>;
  body: unknown;
}

export type ExternalResponder = (
  call: RecordedCall,
) => Response | Promise<Response> | null | undefined;

export interface FakeSupabaseOptions {
  tables?: Record<string, Row[]>;
  /** Column sets that must be unique per table (insert answers 409/23505). */
  uniques?: Record<string, string[][]>;
  rpc?: Record<string, (args: Row) => unknown>;
  /** Answers non-database HTTP calls (uazapi, n8n, edge functions). */
  external?: ExternalResponder;
}

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const parseFilters = (params: URLSearchParams): Record<string, string> => {
  const reserved = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
  const filters: Record<string, string> = {};
  for (const [key, value] of params.entries()) {
    if (!reserved.has(key)) filters[key] = value;
  }
  return filters;
};

const matchesFilter = (row: Row, column: string, expression: string): boolean => {
  const dot = expression.indexOf(".");
  const op = expression.slice(0, dot);
  const raw = expression.slice(dot + 1);
  const value = row[column];
  if (op === "eq") return value !== undefined && value !== null && String(value) === raw;
  if (op === "neq") return String(value) !== raw;
  if (op === "is") {
    if (raw === "null") return value === null || value === undefined;
    if (raw === "true") return value === true;
    if (raw === "false") return value === false;
  }
  // Operators the fake does not model (gte, json paths…) never match, which
  // reads as "no row found" — the safe default for characterization.
  return false;
};

const matchesAll = (row: Row, filters: Record<string, string>): boolean =>
  Object.entries(filters).every(([column, expression]) =>
    column.includes("->") ? false : matchesFilter(row, column, expression)
  );

const wantsObject = (headers: Headers): boolean =>
  (headers.get("Accept") || "").includes("application/vnd.pgrst.object+json");

const readBody = async (request: Request): Promise<unknown> => {
  const text = await request.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

export class FakeSupabase {
  readonly tables: Record<string, Row[]>;
  readonly calls: RecordedCall[] = [];
  private readonly uniques: Record<string, string[][]>;
  private readonly rpcHandlers: Record<string, (args: Row) => unknown>;
  private readonly external?: ExternalResponder;
  private readonly pending: Promise<unknown>[] = [];
  private nextId = 1;

  constructor(options: FakeSupabaseOptions = {}) {
    this.tables = structuredClone(options.tables ?? {});
    this.uniques = options.uniques ?? {};
    this.rpcHandlers = options.rpc ?? {};
    this.external = options.external;
  }

  rows(table: string): Row[] {
    return this.tables[table] ?? [];
  }

  /** Database writes and reads against one table, in call order. */
  callsTo(target: string, method?: string): RecordedCall[] {
    return this.calls.filter((call) =>
      call.target === target && (!method || call.method === method)
    );
  }

  /** Non-database HTTP calls whose URL contains the fragment. */
  externalCalls(urlFragment: string): RecordedCall[] {
    return this.calls.filter((call) =>
      call.target === null && call.url.includes(urlFragment)
    );
  }

  /** Event types logged to crm_event_log, in order. */
  eventTypes(): string[] {
    return this.rows("crm_event_log").map((row) => String(row.event_type));
  }

  /** Background work handed to EdgeRuntime.waitUntil. */
  track(promise: Promise<unknown>): void {
    this.pending.push(promise);
  }

  async settle(): Promise<void> {
    while (this.pending.length > 0) {
      await Promise.allSettled(this.pending.splice(0));
    }
  }

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const body = await readBody(request);

    if (!request.url.startsWith(FAKE_SUPABASE_URL) || !url.pathname.startsWith("/rest/v1/")) {
      const call: RecordedCall = { method: request.method, url: request.url, target: null, filters: {}, body };
      this.calls.push(call);
      const answer = await this.external?.(call);
      return answer ?? jsonResponse(200, {});
    }

    const path = url.pathname.slice("/rest/v1/".length);
    if (path.startsWith("rpc/")) {
      const name = path.slice("rpc/".length);
      this.calls.push({ method: request.method, url: request.url, target: `rpc:${name}`, filters: {}, body });
      const handler = this.rpcHandlers[name];
      return jsonResponse(200, handler ? handler((body ?? {}) as Row) : null);
    }

    const table = path;
    const filters = parseFilters(url.searchParams);
    this.calls.push({ method: request.method, url: request.url, target: table, filters, body });

    if (request.method === "GET") return this.select(table, filters, url, request.headers);
    if (request.method === "POST") return this.insert(table, body, request.headers);
    if (request.method === "PATCH") return this.update(table, filters, body);
    return jsonResponse(204, undefined);
  }

  private select(table: string, filters: Record<string, string>, url: URL, headers: Headers): Response {
    let rows = this.rows(table).filter((row) => matchesAll(row, filters));
    const limit = Number(url.searchParams.get("limit"));
    if (Number.isFinite(limit) && limit > 0) rows = rows.slice(0, limit);
    if (wantsObject(headers)) {
      return rows.length === 1
        ? jsonResponse(200, rows[0])
        : jsonResponse(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
    }
    return jsonResponse(200, rows);
  }

  private insert(table: string, body: unknown, headers: Headers): Response {
    const incoming = (Array.isArray(body) ? body : [body]) as Row[];
    const existing = this.tables[table] ?? (this.tables[table] = []);
    const inserted: Row[] = [];
    for (const raw of incoming) {
      const row: Row = { id: `${table}-${this.nextId++}`, ...raw };
      const violated = (this.uniques[table] ?? []).some((columns) =>
        existing.some((other) => columns.every((column) => other[column] === row[column]))
      );
      if (violated) {
        return jsonResponse(409, { code: "23505", message: `duplicate key value violates unique constraint on ${table}` });
      }
      existing.push(row);
      inserted.push(row);
    }
    if ((headers.get("Prefer") || "").includes("return=representation")) {
      return wantsObject(headers) ? jsonResponse(201, inserted[0]) : jsonResponse(201, inserted);
    }
    return jsonResponse(201, undefined);
  }

  private update(table: string, filters: Record<string, string>, body: unknown): Response {
    for (const row of this.rows(table)) {
      if (matchesAll(row, filters)) Object.assign(row, body as Row);
    }
    return jsonResponse(204, undefined);
  }
}

/**
 * Runs `fn` with fetch, EdgeRuntime and the Supabase env vars pointed at a
 * fresh FakeSupabase, restoring everything afterwards.
 */
export const withFakeSupabase = async (
  options: FakeSupabaseOptions,
  fn: (fake: FakeSupabase) => Promise<void>,
): Promise<void> => {
  const fake = new FakeSupabase(options);
  const globals = globalThis as unknown as Record<string, unknown>;
  const originalFetch = globalThis.fetch;
  const originalEdgeRuntime = globals.EdgeRuntime;
  const originalEnv = {
    SUPABASE_URL: Deno.env.get("SUPABASE_URL"),
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  };

  Deno.env.set("SUPABASE_URL", FAKE_SUPABASE_URL);
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", FAKE_SERVICE_ROLE_KEY);
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    fake.handle(new Request(input, init));
  globals.EdgeRuntime = { waitUntil: (promise: Promise<unknown>) => fake.track(promise) };

  try {
    await fn(fake);
    await fake.settle();
  } finally {
    globalThis.fetch = originalFetch;
    globals.EdgeRuntime = originalEdgeRuntime;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
};
