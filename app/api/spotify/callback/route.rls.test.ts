/**
 * GET /api/spotify/callback with real sessions: the code is exchanged only for
 * a signed-in admin whose browser started the flow. A teacher, a student and a
 * visitor are sent back with an error and Spotify is never called.
 *
 * Spotify itself is the one thing faked here (global fetch): an external service.
 *
 * @see app/api/spotify/callback/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { GET } from './route';

const STATE = 'state-from-authorize';

function callback(state: string | null = STATE) {
  const url = new URL('http://localhost:3000/api/spotify/callback?code=abc');
  if (state) url.searchParams.set('state', state);
  return GET(new Request(url, { headers: { cookie: `spotify_oauth_state=${STATE}` } }));
}

const errorOf = (response: Response) =>
  new URL(response.headers.get('location') as string).searchParams.get('error');

describeIfRls('/api/spotify/callback — who may connect Spotify', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  const realFetch = global.fetch;
  const spotify = jest.fn();
  const env = { ...process.env };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `spotify-cb-${Date.now().toString(36)}`);
    Object.assign(process.env, {
      SPOTIFY_CLIENT_ID: 'cid',
      SPOTIFY_CLIENT_SECRET: 'csecret',
      SPOTIFY_REDIRECT_URI: 'http://localhost:3000/api/spotify/callback',
    });
  }, 60_000);

  beforeEach(() => {
    spotify.mockReset();
    // Only calls to Spotify are faked; the database and GoTrue stay real.
    global.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
      String(input).startsWith('https://accounts.spotify.com/')
        ? spotify(input, init)
        : realFetch(input, init)) as typeof fetch;
  });

  afterAll(async () => {
    global.fetch = realFetch;
    process.env = env;
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it.each(['teacherA', 'teacherB', 'studentA1'] as const)(
    '%s is sent back as forbidden and Spotify is not called',
    async (who) => {
      await actAs(fx[who]);

      const response = await callback();

      expect(errorOf(response)).toBe('forbidden');
      expect(spotify).not.toHaveBeenCalled();
      expect(response.headers.get('set-cookie') ?? '').not.toContain('spotify_refresh_token_once=');
    }
  );

  it('a visitor is sent back as forbidden', async () => {
    actAsAnonymous();

    expect(errorOf(await callback())).toBe('forbidden');
    expect(spotify).not.toHaveBeenCalled();
  });

  it('an admin with a state that does not match is refused before the session is even read', async () => {
    await actAs(admin);

    expect(errorOf(await callback('forged'))).toBe('invalid_state');
    expect(spotify).not.toHaveBeenCalled();
  });

  it('an admin whose browser started the flow gets the token handed over once', async () => {
    spotify.mockResolvedValue({ ok: true, json: async () => ({ refresh_token: 'rt-secret' }) });
    await actAs(admin);

    const response = await callback();

    expect(errorOf(response)).toBeNull();
    expect(spotify).toHaveBeenCalledTimes(1);
    expect(response.headers.get('set-cookie')).toContain('spotify_refresh_token_once=rt-secret');
  });
});
