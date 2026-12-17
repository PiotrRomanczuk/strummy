/**
 * @jest-environment node
 */
import { testConnection } from '@/lib/database/connection';

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

const originalEnv = process.env;

describe('testConnection timeouts', () => {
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

  it('reports a hung database as not connected after the limit, retrying the GET once', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );

    const pending = testConnection();
    await jest.advanceTimersByTimeAsync(5_000 + 500 + 5_000);
    const status = await pending;

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(status.isConnected).toBe(false);
    expect(status.error).toBe('Request timeout after 5000ms');
  });

  it('treats an auth refusal as connected', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('', { status: 401 }));

    const status = await testConnection();

    expect(status).toMatchObject({
      isConnected: true,
      error: 'Connected but requires authentication',
    });
  });
});
