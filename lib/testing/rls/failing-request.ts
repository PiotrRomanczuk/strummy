/**
 * Runs `run` while the database answers one kind of request with an error (a
 * real one does not fail on demand). Every other request reaches the database.
 */
export async function withFailingRequest<T>(
  { method = 'GET', table, code = 'XX000' }: { method?: string; table: string; code?: string },
  run: () => Promise<T>
): Promise<T> {
  const real = global.fetch;
  let failed = 0;
  const spy = jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const sent = init?.method ?? (input instanceof Request ? input.method : 'GET');
    if (url.pathname !== `/rest/v1/${table}` || sent !== method) return real(input, init);
    failed += 1;
    return Response.json({ code, message: 'request failed by the test' }, { status: 500 });
  });
  try {
    const result = await run();
    if (failed === 0) throw new Error(`no ${method} ${table} request was made`);
    return result;
  } finally {
    spy.mockRestore();
  }
}
