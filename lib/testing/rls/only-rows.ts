/**
 * Runs `run` with every read of `table` narrowed to `ids`. The API cuts a list
 * at 1000 rows, so a check on a list of everybody's rows would otherwise depend
 * on how many rows others have. Columns, filters and order stay the app's own.
 */
export async function withOnlyRows<T>(
  table: string,
  ids: string[],
  run: () => Promise<T>
): Promise<T> {
  const real = global.fetch;
  let narrowed = 0;
  const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    if (url.pathname !== `/rest/v1/${table}` || method !== 'GET') return real(input, init);
    narrowed += 1;
    url.searchParams.append('id', `in.(${ids.join(',')})`);
    return real(input instanceof Request ? new Request(url, input) : url, init);
  });
  try {
    const result = await run();
    if (narrowed === 0) throw new Error(`no read of ${table} was made`);
    return result;
  } finally {
    spy.mockRestore();
  }
}
