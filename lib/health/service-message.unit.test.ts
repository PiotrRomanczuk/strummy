/**
 * @jest-environment node
 */
import { checkOllama, checkSupabaseLocal } from './checkers';
import { SERVICE_IDS, describeMessage, failedCheck, identifyCheck } from './service-message';

jest.mock('@/lib/email/smtp-client', () => ({
  __esModule: true,
  default: { verify: jest.fn() },
  isSmtpConfigured: jest.fn(() => false),
}));
jest.mock('@/lib/spotify', () => ({
  getSpotifyCircuitState: () => ({ isOpen: false, consecutiveFailures: 0 }),
}));

describe('describeMessage', () => {
  it.each([
    ['unconfigured', 'Not configured', { messageCode: 'not_configured' }],
    ['unconfigured', 'Not running (optional)', { messageCode: 'not_running_optional' }],
    ['healthy', undefined, { messageCode: 'ok' }],
    [
      'healthy',
      '3 models available',
      { messageCode: 'models_available', messageParams: { count: 3 } },
    ],
    [
      'healthy',
      '1 model available',
      { messageCode: 'models_available', messageParams: { count: 1 } },
    ],
    [
      'degraded',
      'Circuit breaker open (5 failures)',
      { messageCode: 'circuit_open', messageParams: { failures: 5 } },
    ],
    [
      'error',
      'Error: Timeout after 3000ms',
      { messageCode: 'timeout', messageParams: { ms: 3000 } },
    ],
    ['error', 'Error: HTTP 503', { messageCode: 'http_error', messageParams: { status: 503 } }],
    ['error', 'TypeError: fetch failed', { messageCode: 'unreachable' }],
    ['error', undefined, { messageCode: 'unreachable' }],
  ] as const)('%s “%s”', (status, message, expected) => {
    expect(describeMessage({ status, message })).toEqual(expected);
  });
});

describe('identifyCheck / failedCheck', () => {
  it('keeps every field the debug page reads and adds the keys', () => {
    const check = {
      name: 'Spotify',
      status: 'healthy' as const,
      latencyMs: 12,
      details: { a: 1 },
      checkedAt: 'now',
    };
    expect(identifyCheck('spotify', check)).toEqual({
      ...check,
      id: 'spotify',
      messageCode: 'ok',
    });
  });

  it('marks a checker that threw', () => {
    expect(failedCheck('ollama', new Error('boom'))).toMatchObject({
      id: 'ollama',
      name: 'Unknown',
      status: 'error',
      message: 'Error: boom',
      messageCode: 'check_failed',
    });
  });

  it('lists eight distinct ids', () => {
    expect(new Set(SERVICE_IDS).size).toBe(8);
  });
});

describe('codes read from the real checkers’ messages', () => {
  const env = process.env;
  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('reads an unconfigured Supabase', async () => {
    process.env = { ...env, NEXT_PUBLIC_SUPABASE_LOCAL_URL: '' };
    expect(describeMessage(await checkSupabaseLocal())).toEqual({ messageCode: 'not_configured' });
  });

  it('reads an Ollama that is not running', async () => {
    process.env = { ...env, OLLAMA_BASE_URL: '' };
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));
    expect(describeMessage(await checkOllama())).toEqual({
      messageCode: 'not_running_optional',
    });
  });

  it('reads an HTTP failure', async () => {
    process.env = { ...env, OLLAMA_BASE_URL: 'http://ollama.test' };
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('', { status: 502 }));
    expect(describeMessage(await checkOllama())).toEqual({
      messageCode: 'http_error',
      messageParams: { status: 502 },
    });
  });

  it('reads a model count', async () => {
    process.env = { ...env, OLLAMA_BASE_URL: 'http://ollama.test' };
    jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ models: [{}, {}] }), { status: 200 }));
    expect(describeMessage(await checkOllama())).toEqual({
      messageCode: 'models_available',
      messageParams: { count: 2 },
    });
  });
});
