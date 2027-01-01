/**
 * Each checker's three answers: not configured, reachable, and failing. Only the
 * outside services are faked (fetch, SMTP).
 *
 * @jest-environment node
 */
import transporter, { isSmtpConfigured } from '@/lib/email/smtp-client';
import { getSpotifyCircuitState } from '@/lib/spotify';

import {
  checkEmailSmtp,
  checkGoogleCalendar,
  checkGoogleDrive,
  checkOpenRouter,
  checkSpotify,
  checkSupabaseLocal,
  checkSupabaseRemote,
  computeOverall,
} from './checkers';

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { verify: jest.fn() },
  isSmtpConfigured: jest.fn(() => false),
}));
jest.mock('@/lib/spotify', () => ({
  getSpotifyCircuitState: jest.fn(() => ({ isOpen: false, consecutiveFailures: 0 })),
}));

const CONFIGURED = {
  NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://local.test',
  NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'anon',
  NEXT_PUBLIC_SUPABASE_REMOTE_URL: 'http://remote.test',
  NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY: 'anon',
  SPOTIFY_CLIENT_ID: 'id',
  SPOTIFY_CLIENT_SECRET: 'secret',
  GOOGLE_CLIENT_ID: 'id',
  GOOGLE_SERVICE_ACCOUNT_KEY: 'key',
  OPENROUTER_API_KEY: 'key',
};
const env = process.env;

const setEnv = (values: Record<string, string>) => {
  const blank = Object.fromEntries(Object.keys(CONFIGURED).map((key) => [key, '']));
  const fallback = { NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '' };
  process.env = { ...env, ...blank, ...fallback, ...values };
};
const answer = (status: number) =>
  jest.spyOn(global, 'fetch').mockImplementation(async () => new Response(null, { status }));

afterEach(() => {
  process.env = env;
  jest.restoreAllMocks();
});

describe.each([
  ['Supabase Local', checkSupabaseLocal],
  ['Supabase Remote', checkSupabaseRemote],
  ['Spotify', checkSpotify],
  ['Google Calendar', checkGoogleCalendar],
  ['Google Drive', checkGoogleDrive],
  ['OpenRouter', checkOpenRouter],
])('%s', (name, check) => {
  it('is not configured without its variables, and is not called', async () => {
    setEnv({});
    const fetchSpy = answer(200);
    expect(await check()).toMatchObject({ name, status: 'unconfigured' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('is healthy with a latency when it answers', async () => {
    setEnv(CONFIGURED);
    answer(200);
    expect(await check()).toMatchObject({
      name,
      status: 'healthy',
      latencyMs: expect.any(Number),
    });
  });

  it('is an error with the HTTP status when it refuses', async () => {
    setEnv(CONFIGURED);
    answer(503);
    expect(await check()).toMatchObject({ name, status: 'error', message: 'Error: HTTP 503' });
  });
});

it('Spotify is degraded, and left alone, while the circuit breaker is open', async () => {
  setEnv(CONFIGURED);
  const fetchSpy = answer(200);
  jest
    .mocked(getSpotifyCircuitState)
    .mockReturnValueOnce({ isOpen: true, consecutiveFailures: 5 } as never);
  expect(await checkSpotify()).toMatchObject({
    status: 'degraded',
    message: 'Circuit breaker open (5 failures)',
  });
  expect(fetchSpy).not.toHaveBeenCalled();
});

describe('Email SMTP', () => {
  const verify = jest.mocked(transporter.verify) as unknown as jest.Mock;

  it('is not configured without credentials', async () => {
    jest.mocked(isSmtpConfigured).mockReturnValueOnce(false);
    expect(await checkEmailSmtp()).toMatchObject({ status: 'unconfigured' });
  });

  it('follows the answer of the mail server', async () => {
    jest.mocked(isSmtpConfigured).mockReturnValue(true);
    verify.mockResolvedValueOnce(true);
    expect(await checkEmailSmtp()).toMatchObject({ status: 'healthy' });
    verify.mockRejectedValueOnce(new Error('bad login'));
    expect(await checkEmailSmtp()).toMatchObject({ status: 'error', message: 'Error: bad login' });
  });
});

describe('computeOverall', () => {
  const services = (...statuses: string[]) =>
    statuses.map((status) => ({ name: status, status, checkedAt: 'now' })) as never;

  it.each([
    [['healthy', 'unconfigured'], 'healthy'],
    [['healthy', 'degraded'], 'degraded'],
    [['degraded', 'error'], 'error'],
    [['unconfigured'], 'unconfigured'],
  ])('%p is %s', (statuses, overall) => {
    expect(computeOverall(services(...statuses))).toBe(overall);
  });
});
