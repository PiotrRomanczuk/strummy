/**
 * @jest-environment node
 */
import {
  checkGoogleCalendar,
  checkGoogleDrive,
  checkOllama,
  checkOpenRouter,
  checkSpotify,
  checkSupabaseLocal,
  checkSupabaseRemote,
} from './checkers';

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { verify: jest.fn() },
  isSmtpConfigured: jest.fn(() => false),
}));
jest.mock('@/lib/spotify', () => ({
  getSpotifyCircuitState: () => ({ isOpen: false, consecutiveFailures: 0 }),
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

const hangCases: Array<[string, () => Promise<{ status: string; message?: string }>, number]> = [
  ['Supabase Local', checkSupabaseLocal, 3000],
  ['Supabase Remote', checkSupabaseRemote, 3000],
  ['Spotify', checkSpotify, 5000],
  ['Google Calendar', checkGoogleCalendar, 3000],
  ['Google Drive', checkGoogleDrive, 3000],
  ['OpenRouter', checkOpenRouter, 5000],
  ['Ollama', checkOllama, 2000],
];

describe('health checkers', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://local.test',
      NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'anon',
      NEXT_PUBLIC_SUPABASE_REMOTE_URL: 'http://remote.test',
      NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY: 'anon',
      SPOTIFY_CLIENT_ID: 'id',
      SPOTIFY_CLIENT_SECRET: 'secret',
      GOOGLE_CLIENT_ID: 'gid',
      GOOGLE_SERVICE_ACCOUNT_KEY: 'key',
      OPENROUTER_API_KEY: 'k',
      OLLAMA_BASE_URL: 'http://ollama.test',
    };
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    process.env = originalEnv;
  });

  it.each(hangCases)(
    '%s: aborts the hung request at its limit and reports an error',
    async (_name, check, limitMs) => {
      const fetchSpy = hangingFetch();

      const pending = check();
      await jest.advanceTimersByTimeAsync(limitMs);
      const result = await pending;

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const signal = fetchSpy.mock.calls[0][1]?.signal;
      expect(signal?.aborted).toBe(true);
      expect(result.status).toBe('error');
      expect(result.message).toBe(`Error: Timeout after ${limitMs}ms`);
    }
  );

  it('does not abort before the limit', async () => {
    const fetchSpy = hangingFetch();

    const pending = checkSupabaseLocal();
    await jest.advanceTimersByTimeAsync(2_999);

    expect(fetchSpy.mock.calls[0][1]?.signal?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await pending;
  });

  it('keeps the healthy result shape when the service answers', async () => {
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('{"models":[{},{}]}', { status: 200 }));

    const result = await checkOllama();

    expect(result).toMatchObject({
      name: 'Ollama',
      status: 'healthy',
      message: '2 models available',
    });
  });
});
