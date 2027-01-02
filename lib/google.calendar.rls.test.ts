/**
 * The calendar calls of lib/google.ts with real integration rows on the dev
 * database: whose tokens are read, what a refresh saves, and what is asked of
 * Google. Only Google is faked. The calls that the cron, the webhook and a saved
 * lesson make run here signed out: they read the tokens of the lesson's teacher,
 * whoever started them. What needs no database: lib/google.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { google } from 'googleapis';

import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  getCalendarEventsInRange,
  getCalendarEventsInRangeAdmin,
  getGoogleAuthUrl,
  getGoogleClient,
  getGoogleClientAdmin,
  reconcileEventAttendee,
  stopCalendarWatch,
  updateGoogleCalendarEvent,
  watchCalendar,
} from '@/lib/google';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

jest.mock('googleapis', () => {
  const client = {
    setCredentials: jest.fn(),
    refreshAccessToken: jest.fn(),
    generateAuthUrl: jest.fn(({ state }) => `https://accounts.example.test/?state=${state}`),
  };
  return { google: { auth: { OAuth2: jest.fn(() => client) }, calendar: jest.fn() } };
});

const FAR_FUTURE = 9_999_999_999_999;
const FROM = new Date('2035-01-01T00:00:00Z');
const TO = new Date('2035-01-08T00:00:00Z');
const oauthClient = () =>
  new google.auth.OAuth2() as unknown as Record<'setCredentials' | 'refreshAccessToken', jest.Mock>;
/** A calendar that only answers a client holding saved tokens, as Google does. */
const calendarWith = (methods: object) =>
  (google.calendar as unknown as jest.Mock).mockImplementation(
    ({ auth }: { auth?: ReturnType<typeof oauthClient> }) =>
      auth?.setCredentials.mock.calls.length ? methods : {}
  );

describeIfRls('Google Calendar calls and the saved tokens', () => {
  let fx: TwoTeacherFixture;
  const saved = { ...process.env };

  const connect = async (expiresAt = FAR_FUTURE) => {
    const { error } = await fx.service.from('user_integrations').upsert(
      {
        user_id: fx.teacherA.userId,
        provider: 'google',
        access_token: 'old-token',
        refresh_token: 'refresh-token',
        expires_at: expiresAt,
      },
      { onConflict: 'user_id,provider' }
    );
    if (error) throw new Error(error.message);
  };
  const stored = async () => {
    const { data, error } = await fx.service
      .from('user_integrations')
      .select('access_token, refresh_token, expires_at')
      .match({ user_id: fx.teacherA.userId, provider: 'google' })
      .single();
    if (error) throw new Error(error.message);
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.GOOGLE_CLIENT_ID = 'mock-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'mock-client-secret';
    process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/oauth2/callback';
    delete process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET;
    await connect();
  });

  afterAll(async () => {
    process.env = saved;
    if (!fx) return;
    await fx.service.from('user_integrations').delete().eq('user_id', fx.teacherA.userId);
    await fx.cleanup();
  });

  const fresh = {
    access_token: 'new-token',
    refresh_token: 'new-refresh',
    expiry_date: FAR_FUTURE,
  };
  const refreshed = {
    access_token: 'new-token',
    refresh_token: 'new-refresh',
    expires_at: FAR_FUTURE,
  };
  const range = { timeMin: FROM.toISOString(), timeMax: TO.toISOString() };
  const utc = (dateTime: string) => ({ dateTime, timeZone: 'UTC' });

  describe('signed out', () => {
    beforeEach(() => actAsAnonymous());

    it('hands out the saved tokens as they are while they are valid', async () => {
      await getGoogleClientAdmin(fx.teacherA.userId);

      expect(oauthClient().refreshAccessToken).not.toHaveBeenCalled();
      expect(oauthClient().setCredentials.mock.calls).toEqual([
        [{ access_token: 'old-token', refresh_token: 'refresh-token', expiry_date: FAR_FUTURE }],
      ]);
    });

    it('saves a refreshed token before handing the client out', async () => {
      await connect(1);
      oauthClient().refreshAccessToken.mockResolvedValue({ credentials: fresh });

      await getGoogleClientAdmin(fx.teacherA.userId);

      expect(await stored()).toEqual(refreshed);
      expect(oauthClient().setCredentials).toHaveBeenLastCalledWith(fresh);
    });

    it('reports a refused refresh and keeps the saved token', async () => {
      await connect(1);
      oauthClient().refreshAccessToken.mockRejectedValue(new Error('invalid_grant'));

      await expect(getGoogleClientAdmin(fx.teacherA.userId)).rejects.toThrow('Failed to refresh');
      expect((await stored()).access_token).toBe('old-token');
    });

    it('refuses an account that has not connected Google', async () => {
      await expect(getGoogleClientAdmin(fx.teacherB.userId)).rejects.toThrow('not found');
    });

    it('reads the whole range with a series as single lessons, and cancelled ones only when told to', async () => {
      const list = jest.fn().mockResolvedValue({ data: { items: [{ id: 'event-1' }] } });
      calendarWith({ events: { list } });
      const id = fx.teacherA.userId;

      await expect(getCalendarEventsInRangeAdmin(id, FROM, TO)).resolves.toEqual([
        { id: 'event-1' },
      ]);
      await getCalendarEventsInRangeAdmin(id, FROM, TO, { includeCancelled: true });

      const asked = { ...range, singleEvents: true };
      expect(list.mock.calls[0][0]).toMatchObject({ ...asked, showDeleted: false });
      expect(list.mock.calls[1][0]).toMatchObject({ ...asked, showDeleted: true });
    });

    it('reads an empty answer as no events', async () => {
      calendarWith({ events: { list: jest.fn().mockResolvedValue({ data: {} }) } });
      await expect(getCalendarEventsInRangeAdmin(fx.teacherA.userId, FROM, TO)).resolves.toEqual(
        []
      );
    });

    describe('writing a lesson to the calendar', () => {
      const lesson = {
        title: 'Lesson',
        scheduled_at: FROM.toISOString(),
        student_email: 'a@b.test',
      };
      const inserting = (answer: object) => {
        const insert = jest.fn().mockResolvedValue({ data: answer });
        calendarWith({ events: { insert } });
        return () => insert.mock.calls[0][0];
      };

      it('invites the student for an hour and reminds a day and half an hour before', async () => {
        const sent = inserting({ id: 'event-1' });

        await expect(createGoogleCalendarEvent(fx.teacherA.userId, lesson)).resolves.toEqual({
          eventId: 'event-1',
        });

        expect(sent()).toMatchObject({
          calendarId: 'primary',
          requestBody: {
            summary: 'Lesson',
            start: utc('2035-01-01T00:00:00.000Z'),
            end: utc('2035-01-01T01:00:00.000Z'),
            attendees: [{ email: 'a@b.test' }],
            reminders: {
              useDefault: false,
              overrides: [
                { method: 'email', minutes: 1440 },
                { method: 'popup', minutes: 30 },
              ],
            },
          },
        });
      });

      it('takes the length and the notes of the lesson', async () => {
        const sent = inserting({ id: 'event-1' });

        await createGoogleCalendarEvent(fx.teacherA.userId, {
          ...lesson,
          notes: 'Bring a capo',
          duration_minutes: 45,
        });

        expect(sent().requestBody).toMatchObject({
          description: 'Bring a capo',
          end: utc('2035-01-01T00:45:00.000Z'),
        });
      });

      it('is an error when Google gives the event no id', async () => {
        inserting({});
        await expect(createGoogleCalendarEvent(fx.teacherA.userId, lesson)).rejects.toThrow(
          'No event ID'
        );
      });
    });

    // The whole body is compared: a field that was not changed must not be sent.
    it.each([
      ['the title', { title: 'Moved' }, { summary: 'Moved' }],
      ['the notes', { notes: 'Bring a capo' }, { description: 'Bring a capo' }],
      [
        'the time, for an hour',
        { scheduled_at: TO.toISOString() },
        { start: utc('2035-01-08T00:00:00.000Z'), end: utc('2035-01-08T01:00:00.000Z') },
      ],
      [
        'the time and the length',
        { scheduled_at: TO.toISOString(), duration_minutes: 90 },
        { start: utc('2035-01-08T00:00:00.000Z'), end: utc('2035-01-08T01:30:00.000Z') },
      ],
      [
        'the title, the notes and the time together',
        { title: 'Moved', notes: 'Bring a capo', scheduled_at: TO.toISOString() },
        {
          summary: 'Moved',
          description: 'Bring a capo',
          start: utc('2035-01-08T00:00:00.000Z'),
          end: utc('2035-01-08T01:00:00.000Z'),
        },
      ],
    ])('changes only %s and leaves the rest of the event', async (_what, updates, requestBody) => {
      const patch = jest.fn().mockResolvedValue({ data: {} });
      calendarWith({ events: { patch } });

      await updateGoogleCalendarEvent(fx.teacherA.userId, 'event-1', updates);

      expect(patch.mock.calls).toEqual([
        [{ calendarId: 'primary', eventId: 'event-1', requestBody }],
      ]);
    });

    describe('removing an event', () => {
      const removing = (remove: jest.Mock) => {
        calendarWith({ events: { delete: remove } });
        return deleteGoogleCalendarEvent(fx.teacherA.userId, 'event-1');
      };

      it('removes that event, and tries again when Google is busy', async () => {
        const busy = Object.assign(new Error('Backend error'), { code: 503 });
        const remove = jest.fn().mockRejectedValueOnce(busy).mockResolvedValue({});

        await removing(remove);

        const event = { calendarId: 'primary', eventId: 'event-1' };
        expect(remove.mock.calls).toEqual([[event], [event]]);
      });

      it.each([404, 410])('does not try again when it is already gone (%s)', async (code) => {
        const gone = Object.assign(new Error('Resource has been deleted'), { code });
        const remove = jest.fn().mockRejectedValue(gone);

        await expect(removing(remove)).rejects.toBe(gone);
        expect(remove).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('signed in', () => {
    beforeEach(() => actAs(fx.teacherA));

    it('saves a refreshed token before handing the client out', async () => {
      await connect(1);
      oauthClient().refreshAccessToken.mockResolvedValue({ credentials: fresh });

      await getGoogleClient(fx.teacherA.userId);

      expect(await stored()).toEqual(refreshed);
      expect(oauthClient().setCredentials).toHaveBeenLastCalledWith(fresh);
    });

    it("does not give one teacher's session another teacher's tokens", async () => {
      await actAs(fx.teacherB);
      await expect(getGoogleClient(fx.teacherA.userId)).rejects.toThrow('not found');
    });

    // Nothing in the app calls this one yet; the sync reads through the admin version.
    it('reads the events of a range, and an empty answer as none', async () => {
      const list = jest.fn().mockResolvedValueOnce({ data: { items: [{ id: 'event-1' }] } });
      calendarWith({ events: { list: list.mockResolvedValue({ data: {} }) } });
      const read = () => getCalendarEventsInRange(fx.teacherA.userId, FROM, TO);

      await expect(read()).resolves.toEqual([{ id: 'event-1' }]);
      await expect(read()).resolves.toEqual([]);
    });

    it('leaves the event with the one address given', async () => {
      const patch = jest.fn().mockResolvedValue({ data: {} });
      calendarWith({ events: { patch } });

      await reconcileEventAttendee(fx.teacherA.userId, 'event-1', 'real@example.test');

      expect(patch).toHaveBeenCalledWith({
        calendarId: 'primary',
        eventId: 'event-1',
        requestBody: { attendees: [{ email: 'real@example.test' }] },
      });
    });
  });

  it.each([
    ['signed in', () => actAs(fx.teacherA), undefined],
    ['signed out, with the admin client', () => actAsAnonymous(), getGoogleClientAdmin],
  ])('%s, opens a channel with the secret and stops it', async (_who, arrive, getClient) => {
    await arrive();
    process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET = 'mock-webhook-secret';
    const watch = jest
      .fn()
      .mockResolvedValue({ data: { id: 'channel', resourceId: 'resource', expiration: '1234' } });
    const stop = jest.fn().mockResolvedValue({});
    calendarWith({ events: { watch }, channels: { stop } });
    const id = fx.teacherA.userId;

    await expect(watchCalendar(id, 'https://app.test/hook', getClient)).resolves.toEqual({
      channelId: 'channel',
      resourceId: 'resource',
      expiration: 1234,
    });
    await stopCalendarWatch(id, 'channel', 'resource', getClient);

    expect(watch.mock.calls[0][0].requestBody).toMatchObject({
      type: 'web_hook',
      address: 'https://app.test/hook',
      token: 'mock-webhook-secret',
    });
    expect(stop).toHaveBeenCalledWith({ requestBody: { id: 'channel', resourceId: 'resource' } });
  });

  // The address itself is checked in lib/google.test.ts, against the real Google library. This case
  // is here for the coverage lock of lib/google.ts, which counts the database suites only.
  it('builds a consent address that carries the state', () => {
    expect(getGoogleAuthUrl({ state: 'mock-state' })).toContain('state=mock-state');
  });
});
