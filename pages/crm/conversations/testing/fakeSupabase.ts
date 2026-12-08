/**
 * Fake do cliente Supabase para os testes de caracterização das telas de
 * conversas. Grava cada consulta (tabela + cadeia de métodos) e responde com os
 * dados configurados por tabela, sem amarrar o teste à ordem exata dos métodos.
 *
 * Uso no teste:
 *   vi.mock("../../services/supabase", async () => ({
 *     supabase: (await import("./conversations/testing/fakeSupabase")).fakeSupabase,
 *   }));
 */

type Op = [method: string, args: unknown[]];

export type RecordedQuery = { table: string; ops: Op[] };

type QueryResult = { data: unknown; error: { message: string } | null };

type Resolver = (query: RecordedQuery) => QueryResult | undefined;

type RealtimeHandler = (payload: { new: Record<string, unknown> }) => void;

export type RecordedSubscription = {
  channel: string;
  event: string;
  config: Record<string, unknown>;
  handler: RealtimeHandler;
};

type InvokeResult = { data: unknown; error: unknown };

const state = {
  tables: {} as Record<string, unknown[]>,
  queries: [] as RecordedQuery[],
  resolvers: [] as Resolver[],
  rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
  rpcResult: (() => ({ data: null, error: null })) as (name: string, args: Record<string, unknown>) => QueryResult,
  invokeCalls: [] as Array<{ name: string; body: Record<string, unknown> }>,
  invokeResult: (() => Promise.resolve({ data: { success: true }, error: null })) as (name: string, body: Record<string, unknown>) => Promise<InvokeResult>,
  subscriptions: [] as RecordedSubscription[],
  removedChannels: [] as string[],
  authUser: { id: "user-1" } as { id: string } | null,
};

const hasOp = (query: RecordedQuery, method: string) => query.ops.some(([name]) => name === method);

const defaultResult = (query: RecordedQuery): QueryResult => {
  const rows = state.tables[query.table] ?? [];
  if (hasOp(query, "update") || hasOp(query, "delete")) return { data: null, error: null };
  if (hasOp(query, "maybeSingle") || hasOp(query, "single")) return { data: rows[0] ?? null, error: null };
  return { data: rows, error: null };
};

const resolveQuery = (query: RecordedQuery): QueryResult => {
  for (const resolver of state.resolvers) {
    const result = resolver(query);
    if (result) return result;
  }
  return defaultResult(query);
};

const makeQueryBuilder = (table: string): unknown => {
  const query: RecordedQuery = { table, ops: [] };
  state.queries.push(query);
  const builder: unknown = new Proxy({}, {
    get(_target, prop) {
      if (prop === "then") {
        return (resolve: (value: QueryResult) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(resolveQuery(query)).then(resolve, reject);
      }
      return (...args: unknown[]) => {
        query.ops.push([String(prop), args]);
        return builder;
      };
    },
  });
  return builder;
};

const makeChannel = (name: string) => {
  const channel = {
    on: (event: string, config: Record<string, unknown>, handler: RealtimeHandler) => {
      state.subscriptions.push({ channel: name, event, config, handler });
      return channel;
    },
    subscribe: () => channel,
    name,
  };
  return channel;
};

export const fakeSupabase = {
  from: (table: string) => makeQueryBuilder(table),
  rpc: (name: string, args: Record<string, unknown>) => {
    state.rpcCalls.push({ name, args });
    return Promise.resolve(state.rpcResult(name, args));
  },
  channel: (name: string) => makeChannel(name),
  removeChannel: (channel: { name: string }) => {
    state.removedChannels.push(channel.name);
    return Promise.resolve("ok");
  },
  functions: {
    invoke: (name: string, options: { body: Record<string, unknown> }) => {
      state.invokeCalls.push({ name, body: options.body });
      return state.invokeResult(name, options.body);
    },
  },
  auth: {
    getUser: () => Promise.resolve({ data: { user: state.authUser } }),
  },
  storage: {
    from: () => ({
      upload: (path: string) => Promise.resolve({ data: { path }, error: null }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
    }),
  },
};

export const fakeDb = {
  reset() {
    state.tables = {};
    state.queries = [];
    state.resolvers = [];
    state.rpcCalls = [];
    state.rpcResult = () => ({ data: null, error: null });
    state.invokeCalls = [];
    state.invokeResult = () => Promise.resolve({ data: { success: true }, error: null });
    state.subscriptions = [];
    state.removedChannels = [];
    state.authUser = { id: "user-1" };
  },
  setTable(table: string, rows: unknown[]) {
    state.tables[table] = rows;
  },
  /** Resposta específica para uma consulta; devolva undefined para cair no padrão. */
  respond(resolver: Resolver) {
    state.resolvers.push(resolver);
  },
  setRpcResult(fn: (name: string, args: Record<string, unknown>) => QueryResult) {
    state.rpcResult = fn;
  },
  setInvokeResult(fn: (name: string, body: Record<string, unknown>) => Promise<InvokeResult>) {
    state.invokeResult = fn;
  },
  setAuthUser(user: { id: string } | null) {
    state.authUser = user;
  },
  queries: () => state.queries,
  /** Consultas que mudam dados (update/insert/delete) numa tabela, com o payload e os filtros. */
  writes(table: string) {
    return state.queries
      .filter((query) => query.table === table && query.ops.some(([name]) => ["update", "insert", "delete"].includes(name)))
      .map((query) => ({
        kind: query.ops.find(([name]) => ["update", "insert", "delete"].includes(name))?.[0],
        payload: query.ops.find(([name]) => ["update", "insert"].includes(name))?.[1][0],
        filters: query.ops.filter(([name]) => ["eq", "gt", "is", "in"].includes(name)),
      }));
  },
  reads(table: string) {
    return state.queries.filter((query) => query.table === table && hasOp(query, "select") && !query.ops.some(([name]) => ["update", "insert", "delete"].includes(name)));
  },
  rpcCalls: () => state.rpcCalls,
  invokeCalls: () => state.invokeCalls,
  subscriptions: () => state.subscriptions,
  removedChannels: () => state.removedChannels,
};
