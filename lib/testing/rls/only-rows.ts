const KINDS = { GET: 'read', DELETE: 'delete', POST: 'call' };

/**
 * Runs `run` with `change` applied to the query of every `sent` request (a read, a delete,
 * a function that returns rows) on `table`. What it does not touch (columns, filters, order) stays the app's own.
 */
async function withRequestsOn<T>(
  [sent, table]: [keyof typeof KINDS, string],
  change: (query: URLSearchParams) => void,
  run: () => Promise<T>
): Promise<T> {
  const real = global.fetch;
  let changed = 0;
  // Not `jest.spyOn`: on a fetch that is a mock already it would replace the outer one,
  // and these helpers are used one inside another.
  global.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    // A count without rows is a HEAD request: a read too.
    const kind = method === 'HEAD' ? 'GET' : method;
    if (url.pathname !== `/rest/v1/${table}` || kind !== sent) return real(input, init);
    changed += 1;
    change(url.searchParams);
    return real(input instanceof Request ? new Request(url, input) : url, init);
  };
  try {
    const result = await run();
    if (changed === 0) throw new Error(`no ${KINDS[sent]} of ${table} was made`);
    return result;
  } finally {
    global.fetch = real;
  }
}

/**
 * Runs `run` with every read of `table` narrowed to `ids`. The API cuts a list
 * at 1000 rows, so a check on a list of everybody's rows would otherwise depend
 * on how many rows others have.
 */
export const withOnlyRows = <T>(table: string, ids: string[], run: () => Promise<T>) =>
  withRequestsOn(['GET', table], (query) => query.append('id', `in.(${ids.join(',')})`), run);

/**
 * Runs `run` with every delete on `table` narrowed to `ids`: a clean-up of everybody's
 * rows then takes only the suite's own, also when its own filter is lost.
 */
export const withOnlyDeletes = <T>(table: string, ids: string[], run: () => Promise<T>) =>
  withRequestsOn(['DELETE', table], (query) => query.append('id', `in.(${ids.join(',')})`), run);

/**
 * Runs `run` with every read of `table` narrowed to the rows whose `column` is one of
 * `values`: for more rows than fit in an address as ids. A function that returns rows
 * is named as `rpc/<its name>`.
 */
export const withOnlyWhere = <T>(
  table: string,
  column: string,
  values: string[],
  run: () => Promise<T>
) =>
  withRequestsOn(
    [table.startsWith('rpc/') ? 'POST' : 'GET', table],
    (query) => query.append(column, `in.(${values.join(',')})`),
    run
  );

/**
 * Runs `run` with every read of `table` cut at `max` rows, as the API cuts a
 * list at 1000: shows what a person with more rows than that would get. A
 * smaller limit of the app's own stays.
 */
export const withRowCap = <T>(table: string, max: number, run: () => Promise<T>) =>
  withRequestsOn(
    ['GET', table],
    (query) => query.set('limit', String(Math.min(max, Number(query.get('limit') ?? max)))),
    run
  );
