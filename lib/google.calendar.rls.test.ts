/**
 * The calendar calls of lib/google.ts with real integration rows on the dev
 * database: whose tokens are read, what a refresh saves, and what is asked of
 * Google. Only Google is faked.
 */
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
import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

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
const calendarWith = (methods: object) =>
  (google.calendar as unknown as jest.Mock).mockReturnValue(methods);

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
    await connect();
    await actAs(fx.teacherA);
  });

  afterAll(async () => {
    process.env = saved;
    if (!fx) return;
    await fx.service.from('user_integrations').delete().eq('user_id', fx.teacherA.userId);
    await fx.cleanup();
  });

  it.each([
    ['without a session', getGoogleClientAdmin],
    ['under the session', getGoogleClient],
  ])('%s, saves a refreshed token before handing the client out', async (_, getClient) => {
    await connect(1);
    const fresh = {
      access_token: 'new-token',
      refresh_token: 'new-refresh',
      expiry_date: FAR_FUTURE,
    };
    oauthClient().refreshAccessToken.mockResolvedValue({ credentials: fresh });

    await getClient(fx.teacherA.userId);

    expect(await stored()).toEqual({
      access_token: 'new-token',
      refresh_token: 'new-refresh',
      expires_at: FAR_FUTURE,
    });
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

  it("does not give one teacher's session another teacher's tokens", async () => {
    await actAs(fx.teacherB);
    await expect(getGoogleClient(fx.teacherA.userId)).rejects.toThrow('not found');
  });

  it('asks for the whole range, and for cancelled events only when told to', async () => {
    const list = jest.fn().mockResolvedValue({ data: { items: [{ id: 'event-1' }] } });
    calendarWith({ events: { list } });
    const id = fx.teacherA.userId;

    await expect(getCalendarEventsInRangeAdmin(id, FROM, TO)).resolves.toEqual([{ id: 'event-1' }]);
    await getCalendarEventsInRangeAdmin(id, FROM, TO, { includeCancelled: true });
    await expect(getCalendarEventsInRange(id, FROM, TO)).resolves.toHaveLength(1);

    const range = { timeMin: FROM.toISOString(), timeMax: TO.toISOString() };
    expect(list.mock.calls[0][0]).toMatchObject({ ...range, showDeleted: false });
    expect(list.mock.calls[1][0]).toMatchObject({ ...range, showDeleted: true });
  });

  it('reads an empty answer as no events', async () => {
    calendarWith({ events: { list: jest.fn().mockResolvedValue({ data: {} }) } });
    await expect(getCalendarEventsInRangeAdmin(fx.teacherA.userId, FROM, TO)).resolves.toEqual([]);
    await expect(getCalendarEventsInRange(fx.teacherA.userId, FROM, TO)).resolves.toEqual([]);
  });

  it('writes a lesson to the calendar, changes it and removes it', async () => {
    const events = {
      insert: jest.fn().mockResolvedValue({ data: { id: 'event-1' } }),
      patch: jest.fn().mockResolvedValue({ data: {} }),
      delete: jest.fn().mockResolvedValue({}),
    };
    calendarWith({ events });
    const id = fx.teacherA.userId;
    const lesson = { title: 'Lesson', scheduled_at: FROM.toISOString(), student_email: 'a@b.test' };

    await expect(createGoogleCalendarEvent(id, lesson)).resolves.toEqual({ eventId: 'event-1' });
    await updateGoogleCalendarEvent(id, 'event-1', {
      title: 'Moved',
      notes: 'Bring a capo',
      scheduled_at: TO.toISOString(),
    });
    await deleteGoogleCalendarEvent(id, 'event-1');

    expect(events.insert.mock.calls[0][0].requestBody.end.dateTime).toBe(
      '2035-01-01T01:00:00.000Z'
    );
    expect(events.patch.mock.calls[0][0].requestBody).toMatchObject({
      summary: 'Moved',
      description: 'Bring a capo',
      end: { dateTime: '2035-01-08T01:00:00.000Z' },
    });
    expect(events.delete).toHaveBeenCalledWith({ calendarId: 'primary', eventId: 'event-1' });

    events.insert.mockResolvedValue({ data: {} });
    await expect(createGoogleCalendarEvent(id, lesson)).rejects.toThrow('No event ID');
  });

  it('subscribes the address with the secret, and stops the channel', async () => {
    process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET = 'mock-webhook-secret';
    const watch = jest
      .fn()
      .mockResolvedValue({ data: { id: 'channel', resourceId: 'resource', expiration: '1234' } });
    const stop = jest.fn().mockResolvedValue({});
    calendarWith({ events: { watch }, channels: { stop } });

    await expect(watchCalendar(fx.teacherA.userId, 'https://app.test/hook')).resolves.toEqual({
      channelId: 'channel',
      resourceId: 'resource',
      expiration: 1234,
    });
    await stopCalendarWatch(fx.teacherA.userId, 'channel', 'resource');

    expect(watch.mock.calls[0][0].requestBody).toMatchObject({
      type: 'web_hook',
      address: 'https://app.test/hook',
      token: 'mock-webhook-secret',
    });
    expect(stop).toHaveBeenCalledWith({ requestBody: { id: 'channel', resourceId: 'resource' } });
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

  it('builds a consent address that carries the state', () => {
    expect(getGoogleAuthUrl({ state: 'mock-state' })).toContain('state=mock-state');
  });
});
