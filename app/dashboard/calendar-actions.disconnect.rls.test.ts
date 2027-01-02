/**
 * Disconnecting Google under real sessions (`actAs`) on the dev stack: what is
 * asked of Google, and which saved rows go. Only Google is faked; the token that
 * stops a channel is read from the saved row by the real lib/google.ts.
 *
 * @see app/dashboard/calendar-actions.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { disconnectGoogle } from './calendar-actions';

const mockRevoke = jest.fn();
const mockStop = jest.fn();
// The client keeps its token, so that a stop shows whose it was made with.
jest.mock('googleapis', () => {
  class OAuth2 {
    token?: string;
    revokeToken = mockRevoke;
    setCredentials = (saved: { access_token: string }) => void (this.token = saved.access_token);
  }
  const calendar = ({ auth }: { auth: OAuth2 }) => ({
    channels: { stop: (request: object) => mockStop(auth.token, request) },
  });
  return { google: { auth: { OAuth2 }, calendar } };
});

const RUN = `rls-disc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const TABLES = ['user_integrations', 'webhook_subscriptions'] as const;

describeIfRls('disconnectGoogle on the real database', () => {
  let fx: TwoTeacherFixture;
  const savedEnv = { ...process.env };

  const insert = async (table: (typeof TABLES)[number], rows: object[]) => {
    const { error } = await fx.service.from(table).insert(rows);
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
  };
  const integration = (user: SeededUser, provider: string) => ({
    user_id: user.userId,
    provider,
    access_token: `${RUN}-token-${user.email}`,
    refresh_token: `${RUN}-refresh`,
    expires_at: Date.now() + 3_600_000,
  });
  const channel = (user: SeededUser) => ({
    user_id: user.userId,
    provider: 'google_calendar',
    channel_id: `${RUN}-channel-${user.email}`,
    resource_id: `${RUN}-resource`,
    expiration: Date.now() + 3_600_000,
  });
  const clear = async () => {
    for (const table of TABLES) {
      const users = [fx.teacherA.userId, fx.teacherB.userId];
      const { error } = await fx.service.from(table).delete().in('user_id', users);
      if (error) throw new Error(`${table} cleanup failed: ${error.message}`);
    }
  };
  /** The providers saved for the user: integrations, then channels. */
  const saved = async (user: SeededUser) => {
    const providers: string[][] = [];
    for (const table of TABLES) {
      const { data, error } = await fx.service
        .from(table)
        .select('provider')
        .eq('user_id', user.userId)
        .order('provider');
      if (error) throw new Error(error.message);
      providers.push(data.map((row) => row.provider));
    }
    return { integrations: providers[0], channels: providers[1] };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    process.env.GOOGLE_CLIENT_ID = 'mock-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'mock-client-secret';
    process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/oauth2/callback';
  }, 60_000);

  beforeEach(async () => {
    mockRevoke.mockReset().mockResolvedValue({});
    mockStop.mockReset().mockResolvedValue({});
    await clear();
    await insert('user_integrations', [
      integration(fx.teacherA, 'google'),
      integration(fx.teacherA, 'spotify'),
      integration(fx.teacherB, 'google'),
    ]);
    await insert('webhook_subscriptions', [channel(fx.teacherA), channel(fx.teacherB)]);
  });

  afterAll(async () => {
    process.env = savedEnv;
    if (fx) await cleanUpAll(fx, [], clear);
  });

  it("revokes the caller's token, stops their channel and deletes their Google rows, nobody else's", async () => {
    await actAs(fx.teacherA);

    await expect(disconnectGoogle()).resolves.toEqual({ success: true });

    expect(mockRevoke.mock.calls).toEqual([[`${RUN}-token-${fx.teacherA.email}`]]);
    expect(mockStop.mock.calls).toEqual([
      [
        `${RUN}-token-${fx.teacherA.email}`,
        {
          requestBody: { id: `${RUN}-channel-${fx.teacherA.email}`, resourceId: `${RUN}-resource` },
        },
      ],
    ]);
    expect(await saved(fx.teacherA)).toEqual({ integrations: ['spotify'], channels: [] });
    expect(await saved(fx.teacherB)).toEqual({
      integrations: ['google'],
      channels: ['google_calendar'],
    });
  });

  it.each([
    ['revoke the token', mockRevoke],
    ['stop the channel', mockStop],
  ])('deletes the rows also when Google refuses to %s', async (_what, call) => {
    call.mockRejectedValue(new Error('invalid_token'));
    await actAs(fx.teacherA);

    await expect(disconnectGoogle()).resolves.toEqual({ success: true });

    expect(call).toHaveBeenCalledTimes(1);
    expect(await saved(fx.teacherA)).toEqual({ integrations: ['spotify'], channels: [] });
  });

  it('works without a channel to stop', async () => {
    const { error } = await fx.service
      .from('webhook_subscriptions')
      .delete()
      .eq('user_id', fx.teacherA.userId);
    expect(error).toBeNull();
    await actAs(fx.teacherA);

    await expect(disconnectGoogle()).resolves.toEqual({ success: true });

    expect(mockStop).not.toHaveBeenCalled();
    expect(await saved(fx.teacherA)).toEqual({ integrations: ['spotify'], channels: [] });
  });

  it('reports that the connection could not be deleted', async () => {
    await actAs(fx.teacherA);

    const answer = await withFailingRequest({ method: 'DELETE', table: 'user_integrations' }, () =>
      disconnectGoogle()
    );

    expect(answer).toEqual({ success: false, error: 'Failed to disconnect Google' });
    expect((await saved(fx.teacherA)).integrations).toEqual(['google', 'spotify']);
  });

  it('refuses a visitor and asks nothing of Google', async () => {
    await actAsAnonymous();

    await expect(disconnectGoogle()).resolves.toEqual({ success: false, error: 'Unauthorized' });

    expect(mockRevoke).not.toHaveBeenCalled();
    expect(mockStop).not.toHaveBeenCalled();
    expect((await saved(fx.teacherA)).integrations).toEqual(['google', 'spotify']);
  });
});
