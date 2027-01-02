/**
 * Renewing and clearing the Google Calendar channels on real `webhook_subscriptions`
 * rows; only Google is faked. The jobs work on everybody's rows, and the database is
 * shared: every read and delete is narrowed to the suite's own, and the suite lives in
 * 2100, so that a job running elsewhere at the same time leaves its rows alone.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import { getGoogleClientAdmin } from '@/lib/google';
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { withOnlyDeletes, withOnlyRows } from '@/lib/testing/rls/only-rows';

import {
  cleanupExpiredWebhooks,
  findExpiringWebhooks,
  renewExpiringWebhooks,
} from './webhook-renewal';

const mockWatch = jest.fn();
const mockStop = jest.fn();
jest.mock('@/lib/google', () => ({
  watchCalendar: (...args: unknown[]) => mockWatch(...args),
  stopCalendarWatch: (...args: unknown[]) => mockStop(...args),
  getGoogleClientAdmin: jest.fn(),
}));

const TABLE = 'webhook_subscriptions';
const HOUR = 3_600_000;
const NOW = Date.UTC(2100, 0, 1);
const WEEK_LATER = NOW + 7 * 24 * HOUR;
const MISSING = 'Failed to create new webhook: Missing required fields';
const FAILED = 'request failed by the test';
const token = randomUUID();

describeIfRls('Google Calendar channels: renewal and clean-up', () => {
  let fx: TwoTeacherFixture;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  /** What happened outside the database, in order. */
  let events: string[] = [];
  let ids: string[] = [];

  const channel = async (
    who: 'teacherA' | 'teacherB',
    name: string,
    expiration: number,
    provider = 'google_calendar'
  ) => {
    const id = await seedRow(fx.service, TABLE, {
      user_id: fx[who].userId,
      provider,
      channel_id: `${name}-${token}`,
      resource_id: `${name}-resource`,
      expiration,
    });
    ids.push(id);
    return id;
  };
  const stored = async () => {
    const { data, error } = await fx.service
      .from(TABLE)
      .select('id, user_id, provider, channel_id, resource_id, expiration')
      .in('id', ids);
    if (error) throw new Error(error.message);
    return new Map(data.map(({ id, ...row }) => [id as string, row]));
  };
  const renew = () => withOnlyRows(TABLE, ids, renewExpiringWebhooks);
  const nameOf = (channelId: string) => channelId.replace(`-${token}`, '');

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  beforeEach(() => {
    events = [];
    ids = [];
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.com';
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    // The pause between two renewals is noted, not waited for.
    const realTimeout = global.setTimeout;
    jest.spyOn(global, 'setTimeout').mockImplementation(((
      run: () => void,
      ms?: number,
      ...rest: []
    ) => {
      if (ms !== 1000) return realTimeout(run, ms, ...rest);
      events.push('pause');
      return realTimeout(run, 0);
    }) as typeof setTimeout);
    let opened = 0;
    mockWatch.mockReset().mockImplementation(async () => {
      opened += 1;
      events.push(`open new ${opened}`);
      return {
        channelId: `new ${opened}-${token}`,
        resourceId: `new ${opened}-resource`,
        expiration: WEEK_LATER,
      };
    });
    mockStop.mockReset().mockImplementation(async (_user: string, channelId: string) => {
      events.push(`stop ${nameOf(channelId)}`);
    });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    if (ids.length > 0) {
      const { error } = await fx.service.from(TABLE).delete().in('id', ids);
      if (error) throw new Error(error.message);
    }
  });

  afterAll(async () => {
    if (appUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = appUrl;
    await fx?.cleanup();
  });

  describe('findExpiringWebhooks', () => {
    const find = () => withOnlyRows(TABLE, ids, findExpiringWebhooks);

    it('finds the channels that end within a day, ended ones too, and of Google Calendar only', async () => {
      const soon = await channel('teacherA', 'soon', NOW + 24 * HOUR - 1);
      const ended = await channel('teacherB', 'ended', NOW - HOUR);
      await channel('teacherA', 'in a day', NOW + 24 * HOUR);
      await channel('teacherA', 'other', NOW + HOUR, 'google_drive');

      const found = await find();

      expect(new Set(found.map((row) => row.id))).toEqual(new Set([soon, ended]));
      expect(found.find((row) => row.id === soon)).toEqual({
        id: soon,
        user_id: fx.teacherA.userId,
        provider: 'google_calendar',
        channel_id: `soon-${token}`,
        resource_id: 'soon-resource',
        expiration: NOW + 24 * HOUR - 1,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });

    it('rejects when they cannot be read: that is not "none expiring"', async () => {
      await expect(withFailingRequest({ table: TABLE }, findExpiringWebhooks)).rejects.toThrow(
        'Failed to fetch expiring webhooks'
      );
    });
  });

  describe('renewExpiringWebhooks', () => {
    it('opens a new channel, stores it, and only then stops the old one', async () => {
      const id = await channel('teacherA', 'old', NOW + HOUR);
      mockStop.mockImplementation(async () => {
        events.push(`stop, stored is ${nameOf((await stored()).get(id)!.channel_id)}`);
      });

      expect(await renew()).toEqual({
        totalChecked: 1,
        renewed: 1,
        failed: 0,
        skipped: 0,
        results: [
          {
            success: true,
            userId: fx.teacherA.userId,
            oldChannelId: `old-${token}`,
            newChannelId: `new 1-${token}`,
          },
        ],
      });
      expect((await stored()).get(id)).toEqual({
        user_id: fx.teacherA.userId,
        provider: 'google_calendar',
        channel_id: `new 1-${token}`,
        resource_id: 'new 1-resource',
        expiration: WEEK_LATER,
      });
      // The job has no session: the tokens are read with the service role.
      expect(mockWatch.mock.calls).toEqual([
        [
          fx.teacherA.userId,
          'https://app.example.com/api/webhooks/google-calendar',
          getGoogleClientAdmin,
        ],
      ]);
      expect(mockStop.mock.calls).toEqual([
        [fx.teacherA.userId, `old-${token}`, 'old-resource', getGoogleClientAdmin],
      ]);
      expect(events).toEqual(['open new 1', 'stop, stored is new 1', 'pause']);
    });

    it('asks Google for nothing when no channel is about to end', async () => {
      await channel('teacherA', 'fresh', NOW + 48 * HOUR);

      expect(await renew()).toEqual({
        totalChecked: 0,
        renewed: 0,
        failed: 0,
        skipped: 0,
        results: [],
      });
      expect(events).toEqual([]);
    });

    it('renews one after the other, with a pause between', async () => {
      const a = await channel('teacherA', 'old a', NOW + HOUR);
      const b = await channel('teacherB', 'old b', NOW + 2 * HOUR);

      const summary = await renew();

      expect(summary).toMatchObject({ totalChecked: 2, renewed: 2, failed: 0 });
      const [first, second] = summary.results.map((row) => nameOf(row.oldChannelId!));
      expect(new Set([first, second])).toEqual(new Set(['old a', 'old b']));
      expect(events).toEqual([
        'open new 1',
        `stop ${first}`,
        'pause',
        'open new 2',
        `stop ${second}`,
        'pause',
      ]);
      // Each account keeps its own new channel.
      const rows = await stored();
      const [ofA, ofB] = first === 'old a' ? ['new 1', 'new 2'] : ['new 2', 'new 1'];
      expect(nameOf(rows.get(a)!.channel_id)).toBe(ofA);
      expect(nameOf(rows.get(b)!.channel_id)).toBe(ofB);
    });

    it('goes on with the next account when Google refuses one, and says which', async () => {
      await channel('teacherA', 'old a', NOW + HOUR);
      await channel('teacherB', 'old b', NOW + 2 * HOUR);
      mockWatch.mockRejectedValueOnce(new Error('API rate limit'));

      const summary = await renew();

      expect(summary).toMatchObject({ totalChecked: 2, renewed: 1, failed: 1 });
      const refused = mockWatch.mock.calls[0][0];
      expect(summary.results[0]).toEqual({
        success: false,
        userId: refused,
        error: 'API rate limit',
      });
      expect(summary.results[1]).toMatchObject({
        success: true,
        userId: mockWatch.mock.calls[1][0],
      });
      // The refused account keeps the channel it has, and that one is not stopped.
      const rows = [...(await stored()).values()];
      expect(nameOf(rows.find((row) => row.user_id === refused)!.channel_id)).toMatch(/^old/);
      expect(mockStop).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['no channel id: nothing to stop', { channelId: null }, []],
      ['no resource id: nothing to stop', { resourceId: null }, []],
      ['no end date: the new channel is stopped', { expiration: undefined }, ['stop new']],
    ])('does not store an answer with %s', async (...args) => {
      const [, gap, stopped] = args;
      const id = await channel('teacherA', 'old', NOW + HOUR);
      const before = await stored();
      mockWatch.mockResolvedValue({
        channelId: `new-${token}`,
        resourceId: 'new-resource',
        expiration: WEEK_LATER,
        ...gap,
      });

      expect((await renew()).results).toEqual([
        { success: false, userId: fx.teacherA.userId, error: MISSING },
      ]);
      expect((await stored()).get(id)).toEqual(before.get(id));
      expect(events).toEqual([...stopped, 'pause']);
    });

    describe('when the new channel cannot be stored', () => {
      const renewUnstored = () => withFailingRequest({ method: 'PATCH', table: TABLE }, renew);

      it('stops the new channel, not the old one, and reports the write error', async () => {
        const id = await channel('teacherA', 'old', NOW + HOUR);

        expect((await renewUnstored()).results).toEqual([
          { success: false, userId: fx.teacherA.userId, error: FAILED },
        ]);
        expect(mockStop.mock.calls).toEqual([
          [fx.teacherA.userId, `new 1-${token}`, 'new 1-resource', getGoogleClientAdmin],
        ]);
        expect(nameOf((await stored()).get(id)!.channel_id)).toBe('old');
      });

      it('reports the write error, not the stop error, when both fail', async () => {
        await channel('teacherA', 'old', NOW + HOUR);
        mockStop.mockRejectedValue(new Error('Channel not found'));

        expect((await renewUnstored()).results[0].error).toBe(FAILED);
      });
    });

    it('counts as renewed when the old channel cannot be stopped', async () => {
      const id = await channel('teacherA', 'old', NOW + HOUR);
      mockStop.mockRejectedValue(new Error('Channel not found'));

      const { renewed, failed, results } = await renew();
      expect({ renewed, failed }).toEqual({ renewed: 1, failed: 0 });
      expect(results[0]).not.toHaveProperty('error');
      expect(nameOf((await stored()).get(id)!.channel_id)).toBe('new 1');
    });

    it('opens no channel when the app does not know its own address', async () => {
      await channel('teacherA', 'old', NOW + HOUR);
      delete process.env.NEXT_PUBLIC_APP_URL;

      expect((await renew()).results[0].error).toBe(
        'NEXT_PUBLIC_APP_URL environment variable not set'
      );
      expect(mockWatch).not.toHaveBeenCalled();
    });
  });

  describe('cleanupExpiredWebhooks', () => {
    const cleanUp = () => withOnlyDeletes(TABLE, ids, cleanupExpiredWebhooks);

    it('deletes the ended Google Calendar channels and says how many', async () => {
      await channel('teacherA', 'ended a', NOW - 1);
      await channel('teacherB', 'ended b', NOW - 48 * HOUR);
      const kept = [
        await channel('teacherA', 'ends now', NOW),
        await channel('teacherB', 'running', NOW + HOUR),
        await channel('teacherA', 'other', NOW - HOUR, 'google_drive'),
      ];

      expect(await cleanUp()).toBe(2);
      expect(new Set((await stored()).keys())).toEqual(new Set(kept));
      expect(await cleanUp()).toBe(0);
    });

    it('rejects when they cannot be deleted', async () => {
      await expect(
        withFailingRequest({ method: 'DELETE', table: TABLE }, cleanupExpiredWebhooks)
      ).rejects.toThrow('Failed to delete expired webhooks');
    });
  });
});
