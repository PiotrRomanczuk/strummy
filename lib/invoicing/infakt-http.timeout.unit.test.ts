import { createInfaktHttp, INFAKT_REQUEST_TIMEOUT_MS } from './infakt-http';
import type { FetchLike } from './infakt-types';

describe('infakt http timeout', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('aborts a hung request and reports a retryable network error', async () => {
    const hangingFetch: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    const http = createInfaktHttp({ baseUrl: 'https://x.test', apiKey: 'k', fetch: hangingFetch });

    const pending = http.request('POST', '/invoices.json', { body: { a: 1 } });
    await jest.advanceTimersByTimeAsync(INFAKT_REQUEST_TIMEOUT_MS + 1);
    const result = await pending;

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe('network');
      expect(result.error.isRetryable).toBe(true);
    }
  });

  it('passes a signal and does not abort a prompt response', async () => {
    const fetchMock = jest.fn(async (_url: string, _init?: { signal?: AbortSignal }) => ({
      status: 200,
      text: async () => '{"ok":1}',
    }));
    const http = createInfaktHttp({ baseUrl: 'https://x.test', apiKey: 'k', fetch: fetchMock });

    const result = await http.request('GET', '/x.json');

    expect(result.ok).toBe(true);
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(false);
  });
});
