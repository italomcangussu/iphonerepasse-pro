// Dublê do query builder do supabase-js para testes de tela e de serviço.
// Cada `from(tabela)` grava a cadeia de chamadas (select, eq, order...) e, ao ser aguardado,
// devolve o que o `resolve` mandar para aquela cadeia. Serve para travar as MESMAS consultas
// quando o acesso a dados sai da tela e vai para um serviço.
import { vi } from 'vitest';

export type ChainOp = [method: string, args: unknown[]];
export type ChainCall = { table: string; ops: ChainOp[] };
export type ChainResult = { data?: unknown; error?: unknown; count?: number | null };
export type ChainResolver = (call: ChainCall) => ChainResult | Promise<ChainResult>;

const buildChain = (call: ChainCall, resolve: ChainResolver): unknown => {
  const chain: unknown = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'then') {
        return (onFulfilled?: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
          Promise.resolve()
            .then(() => resolve(call))
            .then((result) => ({ data: null, error: null, ...result }))
            .then(onFulfilled, onRejected);
      }
      return (...args: unknown[]) => {
        call.ops.push([String(prop), args]);
        return chain;
      };
    },
  });
  return chain;
};

export const createSupabaseChainMock = (resolve: ChainResolver = () => ({ data: [], error: null })) => {
  const calls: ChainCall[] = [];
  let resolver = resolve;
  const from = vi.fn((table: string) => {
    const call: ChainCall = { table, ops: [] };
    calls.push(call);
    return buildChain(call, (c) => resolver(c));
  });
  return {
    from,
    calls,
    setResolver(next: ChainResolver) {
      resolver = next;
    },
    callsTo(table: string) {
      return calls.filter((call) => call.table === table);
    },
    reset() {
      calls.length = 0;
      from.mockClear();
    },
  };
};

export const hasOp = (call: ChainCall, method: string, ...args: unknown[]) =>
  call.ops.some(([m, a]) => m === method && JSON.stringify(a) === JSON.stringify(args));

export const opNames = (call: ChainCall) => call.ops.map(([method]) => method);
