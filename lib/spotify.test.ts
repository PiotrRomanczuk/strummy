/**
 * @jest-environment node
 *
 * How the Spotify client behaves when Spotify does not: an expired token, a rate
 * limit, server errors, and the circuit breaker. Only `fetch` and the clock are fake.
 */
import {
  clearTokenCache,
  getAudioFeatures,
  getRetryAfter,
  getTrack,
  isRateLimitError,
  resetCircuitBreaker,
  searchTracks,
} from './spotify';

const mockFetch = jest.fn<Promise<Response>, [string, RequestInit?]>();

/** What the API answers, in order; the last answer repeats. Tokens are token-1, token-2, … */
function spotifyAnswers(...answers: (() => Response)[]): void {
  let tokens = 0;
  mockFetch.mockImplementation(async (url) => {
    if (url.startsWith('https://accounts.spotify.com')) {
      return Response.json({ access_token: `token-${++tokens}`, expires_in: 3600 });
    }
    return (answers.length > 1 ? answers.shift()! : answers[0])();
  });
}
const ok = (body: unknown) => () => Response.json(body);
const fails = (status: number, message: string, headers?: HeadersInit) => () =>
  Response.json({ error: { status, message } }, { status, headers });

const apiCalls = () =>
  mockFetch.mock.calls.filter(([url]) => url.startsWith('https://api.spotify.com'));
/** The token of each request to the API. */
const tokensUsed = () =>
  apiCalls().map(([, init]) => new Headers(init?.headers).get('Authorization'));

/** Lets every retry delay pass and returns what the call threw. */
async function errorOf(call: Promise<unknown>): Promise<unknown> {
  const settled = call.then(
    () => undefined,
    (error: unknown) => error
  );
  await jest.runAllTimersAsync();
  return settled;
}

describe('Spotify Error Handling', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers();
    mockFetch.mockReset();
    global.fetch = mockFetch as typeof fetch;
    resetCircuitBreaker();
    clearTokenCache();
    process.env = {
      ...originalEnv,
      SPOTIFY_CLIENT_ID: 'test-client-id',
      SPOTIFY_CLIENT_SECRET: 'test-client-secret',
    };
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
    process.env = originalEnv;
  });

  describe('token', () => {
    it.each([
      ['searchTracks', () => searchTracks('test query'), { tracks: { items: [] } }],
      ['getTrack', () => getTrack('track123'), { id: 'track123' }],
      ['getAudioFeatures', () => getAudioFeatures('track123'), { tempo: 120 }],
    ])('%s retries a 401 once with a fresh token', async (_name, call, answer) => {
      spotifyAnswers(fails(401, 'Invalid token'), ok(answer));

      await expect(call()).resolves.toEqual(answer);
      expect(tokensUsed()).toEqual(['Bearer token-1', 'Bearer token-2']);
    });

    it('should fail after one retry on persistent 401', async () => {
      spotifyAnswers(fails(401, 'Invalid token'));

      await expect(searchTracks('test query')).rejects.toThrow('Unauthorized');
      expect(apiCalls()).toHaveLength(2);
    });

    it('should use cached token for subsequent requests', async () => {
      spotifyAnswers(ok({ tracks: { items: [] } }));

      await searchTracks('query 1');
      await searchTracks('query 2');

      expect(tokensUsed()).toEqual(['Bearer token-1', 'Bearer token-1']);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });
  });

  describe('Error Responses', () => {
    it('passes on the message of Spotify for a 404, without a retry', async () => {
      spotifyAnswers(fails(404, 'Track not found'));

      await expect(getTrack('invalid-id')).rejects.toThrow('Track not found');
      expect(apiCalls()).toHaveLength(1);
    });

    it('names the status when the answer is not JSON', async () => {
      spotifyAnswers(
        () => new Response('<h1>Not here</h1>', { status: 404, statusText: 'Not Found' })
      );

      await expect(getTrack('track123')).rejects.toThrow('Not Found');
    });

    it('names the failed action when the network is down', async () => {
      spotifyAnswers(() => {
        throw new TypeError('fetch failed');
      });

      await expect(searchTracks('query')).rejects.toThrow(
        'Failed to search Spotify tracks: fetch failed'
      );
    });

    it('recovers from a passing server error by itself, trying again after 1 s and then 2 s', async () => {
      spotifyAnswers(fails(503, 'Unavailable'), fails(503, 'Unavailable'), ok({ id: 'track123' }));

      const track = getTrack('track123');
      await jest.advanceTimersByTimeAsync(900);
      expect(apiCalls()).toHaveLength(1);
      await jest.advanceTimersByTimeAsync(2_000);
      expect(apiCalls()).toHaveLength(2);
      await jest.advanceTimersByTimeAsync(200);

      await expect(track).resolves.toEqual({ id: 'track123' });
      expect(apiCalls()).toHaveLength(3);
    });
  });

  describe('rate limit', () => {
    it('waits as long as Spotify asks before it tries again', async () => {
      spotifyAnswers(fails(429, 'Slow down', { 'Retry-After': '15' }), ok({ id: 'track123' }));

      const track = getTrack('track123');
      await jest.advanceTimersByTimeAsync(14_900);
      expect(apiCalls()).toHaveLength(1);
      await jest.advanceTimersByTimeAsync(200);

      await expect(track).resolves.toEqual({ id: 'track123' });
      expect(apiCalls()).toHaveLength(2);
    });

    it('a lasting one is recognised by isRateLimitError, with the wait from getRetryAfter', async () => {
      spotifyAnswers(fails(429, 'Slow down', { 'Retry-After': '15' }));

      const error = await errorOf(getTrack('track123'));

      expect(isRateLimitError(error)).toBe(true);
      expect(getRetryAfter(error)).toBe(15);
    });

    it('any other failure is not a rate limit and has no wait', async () => {
      spotifyAnswers(fails(404, 'Track not found'));

      const error = await errorOf(getTrack('track123'));

      expect(error).toBeInstanceOf(Error);
      expect(isRateLimitError(error)).toBe(false);
      expect(getRetryAfter(error)).toBeUndefined();
    });
  });

  describe('Circuit Breaker', () => {
    const failTimes = async (times: number, status = 404) => {
      spotifyAnswers(fails(status, 'No answer'));
      for (let i = 0; i < times; i++) await errorOf(getTrack('track123'));
      spotifyAnswers(ok({ id: 'track123' }));
      mockFetch.mockClear();
    };

    it('stays closed after four failures in a row, and a success starts the count again', async () => {
      await failTimes(4);
      await expect(getTrack('track123')).resolves.toEqual({ id: 'track123' });
      await failTimes(4);
      await expect(getTrack('track123')).resolves.toEqual({ id: 'track123' });
    });

    it.each([
      ['refusals', 404],
      ['lasting server errors', 503],
    ])('opens after five %s in a row: no request leaves for a minute', async (_what, status) => {
      await failTimes(5, status);

      await expect(getTrack('track123')).rejects.toThrow('circuit breaker is open');
      await jest.advanceTimersByTimeAsync(59_000);
      await expect(searchTracks('query')).rejects.toThrow('circuit breaker is open');
      expect(mockFetch).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(1_000);
      await expect(getTrack('track123')).resolves.toEqual({ id: 'track123' });
    });
  });
});
