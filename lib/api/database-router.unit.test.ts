/**
 * @jest-environment node
 */
import { DatabaseRouter } from './database-router';

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const originalEnv = process.env;

/** A fake fetch that never answers; rejects only when its request is aborted. */
function hangingFetch() {
  return jest.spyOn(global, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })
  );
}

describe('DatabaseRouter timeouts', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://db.test',
      NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'anon',
    };
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    process.env = originalEnv;
  });

  it('aborts a hung POST after 5 s and does not retry it', async () => {
    const fetchSpy = hangingFetch();

    const pending = new DatabaseRouter().post('/profiles', { a: 1 });
    await jest.advanceTimersByTimeAsync(5_000);
    const result = await pending;

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.status).toBe(0);
    expect(result.error?.message).toBe('Request timeout after 5000ms');
  });

  it('retries a hung GET once, each attempt limited to 5 s', async () => {
    const fetchSpy = hangingFetch();

    const pending = new DatabaseRouter().get('/profiles');
    await jest.advanceTimersByTimeAsync(5_000 + 500 + 5_000);
    const result = await pending;

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(result.error?.message).toBe('Request timeout after 5000ms');
  });

  it('still returns the parsed response when the service answers', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify([{ id: 1 }]), { status: 200 }));

    const result = await new DatabaseRouter().get('/profiles');

    expect(result).toEqual({ data: [{ id: 1 }], error: null, status: 200, isLocal: true });
  });
});
