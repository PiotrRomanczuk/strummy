/**
 * Connecting Google on the real database: /api/auth/google starts the flow,
 * /api/oauth2/callback stores the tokens in user_integrations — only for a
 * teacher or admin, and only for the account that started the flow.
 *
 * Real sessions (`actAs`, whose cookie jar also carries the state cookie the
 * start route sets), real profile lookup, real RLS on the upsert. Only Google
 * itself is faked (`@/lib/google`): the consent URL and the code exchange.
 *
 * @see app/api/auth/google/route.ts
 * @see app/api/oauth2/callback/route.ts
 * @see lib/auth/google-integration-access.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';

import { GOOGLE_OAUTH_STATE_COOKIE, parseOAuthStateCookie } from '@/lib/auth/google-oauth-state';
import { getGoogleAuthUrl, getGoogleOAuth2Client } from '@/lib/google';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { GET as startRoute } from '@/app/api/auth/google/route';
import { GET as callbackRoute } from './route';

jest.mock('@/lib/google', () => ({
  getGoogleAuthUrl: jest.fn(),
  getGoogleOAuth2Client: jest.fn(),
}));

const ORIGIN = 'http://localhost:3000';

/** Where a route redirected to: Next's redirect() throws a NEXT_REDIRECT digest. */
async function redirectOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    const digest = (error as { digest?: string }).digest;
    if (digest?.startsWith('NEXT_REDIRECT')) return digest.split(';')[2];
    throw error;
  }
  throw new Error('expected a redirect');
}

const start = () => redirectOf(() => startRoute(new NextRequest(`${ORIGIN}/api/auth/google`)));
const finish = (state: string) =>
  redirectOf(() =>
    callbackRoute(new NextRequest(`${ORIGIN}/api/oauth2/callback?code=fake-code&state=${state}`))
  );
const stateCookie = async () => (await cookies()).get(GOOGLE_OAUTH_STATE_COOKIE)?.value;

describeIfRls('Google connect — session, state and role on the real database', () => {
  let fx: TwoTeacherFixture;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const accessToken = `rls-google-${token}`;

  const integrationOf = async (user: SeededUser) => {
    const { data } = await fx.service
      .from('user_integrations')
      .select('access_token')
      .eq('user_id', user.userId)
      .eq('provider', 'google');
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  beforeEach(() => {
    (getGoogleAuthUrl as jest.Mock).mockReturnValue('https://accounts.google.com/o/oauth2/auth');
    (getGoogleOAuth2Client as jest.Mock).mockReturnValue({
      getToken: jest.fn().mockResolvedValue({
        tokens: { access_token: accessToken, refresh_token: null, expiry_date: Date.now() },
      }),
    });
  });

  afterAll(async () => {
    if (!fx) return;
    const owners = [fx.teacherA, fx.teacherB, fx.studentA1].map((u) => u.userId);
    await fx.service.from('user_integrations').delete().in('user_id', owners);
    await fx.cleanup();
  });

  it('sends an anonymous visitor to sign-in', async () => {
    actAsAnonymous();
    expect(await start()).toBe('/sign-in');
  });

  it('a student cannot start the flow, and no state cookie is set', async () => {
    await actAs(fx.studentA1);
    expect(await start()).toBe('/dashboard?error=google_auth_forbidden');
    expect(await stateCookie()).toBeUndefined();
  });

  it('a student cannot finish a flow either, even with a state cookie of their own', async () => {
    await actAs(fx.studentA1);
    const state = 'student-made-up-state';
    (await cookies()).set(GOOGLE_OAUTH_STATE_COOKIE, `${fx.studentA1.userId}.${state}`);
    expect(await finish(state)).toBe('/dashboard?error=google_auth_forbidden');
    expect(await integrationOf(fx.studentA1)).toEqual([]);
  });

  it('teacher B cannot finish a flow teacher A started', async () => {
    await actAs(fx.teacherA);
    await start();
    const cookieOfA = (await stateCookie()) ?? '';
    const parsed = parseOAuthStateCookie(cookieOfA);
    expect(parsed?.owner).toBe(fx.teacherA.userId);

    await actAs(fx.teacherB);
    (await cookies()).set(GOOGLE_OAUTH_STATE_COOKIE, cookieOfA);
    expect(await finish(parsed?.state ?? '')).toBe('/dashboard?error=google_auth_state');
    expect(await integrationOf(fx.teacherB)).toEqual([]);
  });

  it('a wrong state is refused', async () => {
    await actAs(fx.teacherA);
    await start();
    expect(await finish('not-the-state')).toBe('/dashboard?error=google_auth_state');
    expect(await integrationOf(fx.teacherA)).toEqual([]);
  });

  it('a teacher connects Google: tokens land on their own account', async () => {
    await actAs(fx.teacherA);
    expect(await start()).toBe('https://accounts.google.com/o/oauth2/auth');
    const state = parseOAuthStateCookie(await stateCookie())?.state ?? '';

    expect(await finish(state)).toBe('/dashboard?success=google_connected');
    expect(await integrationOf(fx.teacherA)).toEqual([{ access_token: accessToken }]);
  });
});
