import { fetchWithTimeout, FetchTimeoutError } from './fetch-with-timeout';

// jsdom has no global Response: a minimal stand-in with what the helper reads.
const res = (status: number, headers: Record<string, string> = {}): Response =>
  ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name: string) => headers[name] ?? null },
  }) as unknown as Response;

/** fetch that never resolves but rejects when its signal aborts */
const hangingFetch = jest.fn(
  (_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () =>
        reject(new DOMException('aborted', 'AbortError'))
      );
    })
);

describe('fetchWithTimeout', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    hangingFetch.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('returns the response on success', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(res(200));
    const response = await fetchWithTimeout('https://x.test', { fetchImpl });
    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects with FetchTimeoutError after timeoutMs', async () => {
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl: hangingFetch,
      timeoutMs: 1000,
    });
    const assertion = expect(promise).rejects.toBeInstanceOf(FetchTimeoutError);
    await jest.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it('timeout error message names the limit', async () => {
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl: hangingFetch,
      timeoutMs: 250,
    });
    const assertion = expect(promise).rejects.toThrow('Request timeout after 250ms');
    await jest.advanceTimersByTimeAsync(250);
    await assertion;
  });

  it('propagates the caller signal and does not report it as timeout', async () => {
    const caller = new AbortController();
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl: hangingFetch,
      signal: caller.signal,
      retries: 2,
    });
    const assertion = expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    caller.abort();
    await assertion;
    expect(hangingFetch).toHaveBeenCalledTimes(1);
  });

  it('retries a 503 and succeeds', async () => {
    const fetchImpl = jest.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200));
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl,
      retries: 2,
      retryDelayMs: 100,
    });
    await jest.advanceTimersByTimeAsync(100);
    expect((await promise).status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('retries a network error with growing delay', async () => {
    const fetchImpl = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(res(200));
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl,
      retries: 2,
      retryDelayMs: 100,
    });
    await jest.advanceTimersByTimeAsync(100);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(200);
    expect((await promise).status).toBe(200);
  });

  it('returns the last retryable response when retries run out', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(res(502));
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl,
      retries: 1,
      retryDelayMs: 10,
    });
    await jest.advanceTimersByTimeAsync(10);
    expect((await promise).status).toBe(502);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 400', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(res(400));
    const response = await fetchWithTimeout('https://x.test', { fetchImpl, retries: 3 });
    expect(response.status).toBe(400);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not retry POST without retryNonIdempotent', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(res(503));
    const response = await fetchWithTimeout('https://x.test', {
      fetchImpl,
      method: 'POST',
      retries: 3,
    });
    expect(response.status).toBe(503);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries POST when retryNonIdempotent is set', async () => {
    const fetchImpl = jest.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200));
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl,
      method: 'POST',
      retries: 1,
      retryNonIdempotent: true,
      retryDelayMs: 10,
    });
    await jest.advanceTimersByTimeAsync(10);
    expect((await promise).status).toBe(200);
  });

  it('honours Retry-After in seconds', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(res(429, { 'Retry-After': '2' }))
      .mockResolvedValueOnce(res(200));
    const promise = fetchWithTimeout('https://x.test', {
      fetchImpl,
      retries: 1,
      retryDelayMs: 10,
    });
    await jest.advanceTimersByTimeAsync(1999);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect((await promise).status).toBe(200);
  });

  it('caps Retry-After', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(res(503, { 'Retry-After': '9999' }))
      .mockResolvedValueOnce(res(200));
    const promise = fetchWithTimeout('https://x.test', { fetchImpl, retries: 1 });
    await jest.advanceTimersByTimeAsync(10_000);
    expect((await promise).status).toBe(200);
  });
});
