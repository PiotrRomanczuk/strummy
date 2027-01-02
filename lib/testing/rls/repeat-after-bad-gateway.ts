/**
 * The gateway of the stack sometimes takes a connection that the service behind it has just
 * closed. A GET it sends again by itself; a write gets its own 502 ("An invalid response was
 * received from the upstream server"). That is not the code under test, so a request to the
 * stack is sent once more. A service that is down answers the second one with a 502 too, and
 * the test sees it. Every repeat is printed: had the service got the first one after all, the
 * write would be there twice.
 */
export function repeatAfterBadGateway(send: typeof fetch, stack: URL): typeof fetch {
  return async (input, init) => {
    const response = await send(input, init);
    // A Request can be read only once; the Supabase client passes an address.
    if (response.status !== 502 || input instanceof Request) return response;
    const { origin, pathname } = new URL(input);
    if (origin !== stack.origin) return response;
    const method = init?.method ?? 'GET';
    process.stderr.write(`502 from the gateway, sent once more: ${method} ${pathname}\n`);
    return send(input, init);
  };
}
