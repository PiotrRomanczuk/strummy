/**
 * Runs `run` with `change` applied to the query of every read of `table`. What
 * it does not touch (columns, filters, order) stays the app's own.
 */
async function withReadsOf<T>(
  table: string,
  change: (query: URLSearchParams) => void,
  run: () => Promise<T>
): Promise<T> {
  const real = global.fetch;
  let changed = 0;
  const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    if (url.pathname !== `/rest/v1/${table}` || method !== 'GET') return real(input, init);
    changed += 1;
    change(url.searchParams);
    return real(input instanceof Request ? new Request(url, input) : url, init);
  });
  try {
    const result = await run();
    if (changed === 0) throw new Error(`no read of ${table} was made`);
    return result;
  } finally {
    spy.mockRestore();
  }
}

/**
 * Runs `run` with every read of `table` narrowed to `ids`. The API cuts a list
 * at 1000 rows, so a check on a list of everybody's rows would otherwise depend
 * on how many rows others have.
 */
export const withOnlyRows = <T>(table: string, ids: string[], run: () => Promise<T>) =>
  withReadsOf(table, (query) => query.append('id', `in.(${ids.join(',')})`), run);

/**
 * Runs `run` with every read of `table` cut at `max` rows, as the API cuts a
 * list at 1000: shows what a person with more rows than that would get. A
 * smaller limit of the app's own stays.
 */
export const withRowCap = <T>(table: string, max: number, run: () => Promise<T>) =>
  withReadsOf(
    table,
    (query) => query.set('limit', String(Math.min(max, Number(query.get('limit') ?? max)))),
    run
  );
