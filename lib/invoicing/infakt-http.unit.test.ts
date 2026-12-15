/**
 * @jest-environment node
 */
/**
 * The inFakt HTTP layer with a hand-made `fetch` — no network. What matters
 * for money: the API key travels only in the header, never in the URL, the
 * body or a log line; every failure comes back as a value (never a throw);
 * only transient failures are flagged retryable, so a refused invoice is
 * not sent twice.
 */
import { buildUrl, createInfaktHttp } from './infakt-http';
import type { FetchLike } from './infakt-types';

// Built at run time so secret scanners do not read it as a real key.
const API_KEY = ['fixture', 'infakt', String(Date.now())].join('-');
const BASE = 'https://api.sandbox-infakt.pl/api/v3';

type Call = { url: string; init?: Parameters<FetchLike>[1] };

function fakeFetch(reply: { status: number; body: string } | Error) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    calls.push({ url, init });
    if (reply instanceof Error) throw reply;
    return { status: reply.status, text: async () => reply.body };
  };
  return { fetch, calls };
}

function makeHttp(reply: { status: number; body: string } | Error) {
  const fake = fakeFetch(reply);
  const warn = jest.fn();
  const http = createInfaktHttp({
    baseUrl: BASE,
    apiKey: API_KEY,
    fetch: fake.fetch,
    logger: { warn },
  });
  return { http, calls: fake.calls, warn };
}

describe('buildUrl', () => {
  it('joins base and path without a doubled slash', () => {
    expect(buildUrl(`${BASE}/`, '/invoices.json')).toBe(`${BASE}/invoices.json`);
    expect(buildUrl(`${BASE}///`, '/invoices.json')).toBe(`${BASE}/invoices.json`);
  });

  it('encodes brackets, spaces and non-ASCII query values, and stringifies numbers', () => {
    const url = buildUrl(BASE, '/clients.json', {
      'q[last_name_eq]': 'Żółć & Syn',
      limit: 25,
    });
    expect(url).toBe(
      `${BASE}/clients.json?q%5Blast_name_eq%5D=%C5%BB%C3%B3%C5%82%C4%87+%26+Syn&limit=25`
    );
  });

  it('adds no question mark without a query', () => {
    expect(buildUrl(BASE, '/invoices.json', {})).toBe(`${BASE}/invoices.json`);
  });
});

describe('createInfaktHttp: request', () => {
  it('sends the API key in the header only', async () => {
    const { http, calls } = makeHttp({ status: 200, body: '{"id":1}' });
    await http.request('POST', '/invoices.json', { body: { invoice: { kind: 'vat' } } });

    const [call] = calls;
    expect(call.init?.headers).toMatchObject({
      'X-inFakt-ApiKey': API_KEY,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    });
    expect(call.url).not.toContain(API_KEY);
    expect(call.init?.body).not.toContain(API_KEY);
    expect(call.init?.method).toBe('POST');
    expect(JSON.parse(call.init?.body ?? '')).toEqual({ invoice: { kind: 'vat' } });
  });

  it('sends no body when none is given', async () => {
    const { http, calls } = makeHttp({ status: 200, body: '{}' });
    await http.request('GET', '/invoices/1.json');
    expect(calls[0].init?.body).toBeUndefined();
  });

  it('returns the parsed JSON on 2xx', async () => {
    const { http } = makeHttp({ status: 201, body: '{"id":7,"number":"FV/1"}' });
    await expect(http.request('POST', '/invoices.json')).resolves.toEqual({
      ok: true,
      value: { id: 7, number: 'FV/1' },
    });
  });

  it.each([
    ['', 204],
    ['   \n', 200],
  ])('treats the blank body %j (%i) as null', async (body, status) => {
    const { http } = makeHttp({ status, body });
    await expect(http.request('POST', '/invoices/1/paid.json')).resolves.toEqual({
      ok: true,
      value: null,
    });
  });

  it('reports a 2xx with a broken body as invalid_response, not as success', async () => {
    const { http, warn } = makeHttp({ status: 200, body: '<html>maintenance</html>' });
    const result = await http.request('GET', '/invoices.json');
    expect(result).toMatchObject({ ok: false, error: { kind: 'invalid_response', status: 200 } });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('never throws on a network failure and marks it retryable', async () => {
    const { http, warn } = makeHttp(new Error(`connect ECONNREFUSED while sending ${API_KEY}`));
    const result = await http.request('POST', '/invoices.json');
    expect(result).toMatchObject({
      ok: false,
      error: { kind: 'network', status: null, isRetryable: true },
    });
    // the raw error text (which could echo a secret) is neither returned nor logged
    expect(JSON.stringify(result)).not.toContain(API_KEY);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(API_KEY);
  });

  it('survives a body that cannot be read', async () => {
    const http = createInfaktHttp({
      baseUrl: BASE,
      apiKey: API_KEY,
      fetch: async () => ({
        status: 200,
        text: async () => {
          throw new Error('socket hang up');
        },
      }),
    });
    await expect(http.request('GET', '/invoices.json')).resolves.toMatchObject({
      ok: false,
      error: { kind: 'network', isRetryable: true },
    });
  });

  it('logs the failure without the key, the body or the payload', async () => {
    const { http, warn } = makeHttp({
      status: 422,
      body: JSON.stringify({ errors: { bank_account: ['blank'] }, secret: 'do-not-log' }),
    });
    await http.request('POST', '/invoices.json', { body: { invoice: { note: 'do-not-log' } } });

    expect(warn).toHaveBeenCalledWith('inFakt refused a request', {
      method: 'POST',
      path: '/invoices.json',
      status: 422,
      kind: 'no_bank_account',
    });
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain(API_KEY);
    expect(logged).not.toContain('do-not-log');
  });

  it('works without a logger', async () => {
    const http = createInfaktHttp({
      baseUrl: BASE,
      apiKey: API_KEY,
      fetch: async () => ({ status: 500, text: async () => '' }),
    });
    await expect(http.request('GET', '/invoices.json')).resolves.toMatchObject({
      ok: false,
      error: { kind: 'http', status: 500, isRetryable: true },
    });
  });
});
