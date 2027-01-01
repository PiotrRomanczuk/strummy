/**
 * A scripted Supabase client for route unit tests that only need to steer the
 * result of each query and see what was written.
 *
 * Every builder method (select, eq, update, order, single, …) returns the same
 * chain; awaiting the chain, or calling `single()`, resolves to the next
 * scripted result for that table (the last one repeats).
 *
 *   const { client, calls } = fakeSupabase({ songs: [{ data: [], error: null }] });
 *   calls('songs', 'update')  // → [[{ status: 'approved' }]]  (args of each call)
 */
export type QueryResult = { data?: unknown; error?: unknown; count?: number | null };

type Call = { table: string; method: string; args: unknown[] };

export function fakeSupabase(script: Record<string, QueryResult[]>) {
  const log: Call[] = [];
  const position: Record<string, number> = {};

  function chainFor(table: string, result: QueryResult) {
    const chain: unknown = new Proxy(
      {},
      {
        get(_target, property) {
          if (property === 'then') {
            return (resolve: (value: QueryResult) => unknown, reject: (e: unknown) => unknown) =>
              Promise.resolve({ data: null, error: null, ...result }).then(resolve, reject);
          }
          return (...args: unknown[]) => {
            log.push({ table, method: String(property), args });
            return chain;
          };
        },
      }
    );
    return chain;
  }

  const client = {
    from: jest.fn((table: string) => {
      const results = script[table] ?? [{ data: null, error: null }];
      const index = Math.min(position[table] ?? 0, results.length - 1);
      position[table] = (position[table] ?? 0) + 1;
      return chainFor(table, results[index]);
    }),
  };

  const calls = (table: string, method: string) =>
    log.filter((call) => call.table === table && call.method === method).map((call) => call.args);

  return { client, calls };
}
