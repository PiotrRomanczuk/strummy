/**
 * @jest-environment node
 *
 * The Google Calendar calls that run without a session (cron, webhook), the
 * watch subscription and the attendee swap. Google and the database are faked.
 */

import { google } from 'googleapis';

import {
  getCalendarEventsInRangeAdmin,
  getGoogleClientAdmin,
  reconcileEventAttendee,
  watchCalendar,
} from '@/lib/google';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

jest.mock('server-only', () => ({}));
jest.mock('googleapis', () => {
  const client = { setCredentials: jest.fn(), refreshAccessToken: jest.fn() };
  return { google: { auth: { OAuth2: jest.fn(() => client) }, calendar: jest.fn() } };
});
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), info: jest.fn() } }));
jest.mock('@/lib/ai/retry', () => ({
  withRetry: jest.fn((run: () => unknown) => run()),
  AI_PROVIDER_RETRY_CONFIG: {},
}));

const FAR_FUTURE = 9_999_999_999_999;
const oauthClient = () =>
  new google.auth.OAuth2() as unknown as Record<'setCredentials' | 'refreshAccessToken', jest.Mock>;

/** A database holding one integration row (or none); `update` records what is saved. */
const database = (row: Record<string, unknown> | null) => {
  const update = jest.fn();
  const read = async () => ({ data: row, error: null });
  const query = {
    from: () => query,
    select: () => query,
    eq: () => query,
    single: read,
    maybeSingle: read,
    update: (patch: unknown) => {
      update(patch);
      return query;
    },
  };
  return { query, update };
};
const connected = (expiresAt = FAR_FUTURE) => ({
  access_token: 'old-token',
  refresh_token: 'refresh-token',
  expires_at: expiresAt,
});
const calendarWith = (methods: object) =>
  (google.calendar as unknown as jest.Mock).mockReturnValue(methods);

beforeEach(() => {
  jest.clearAllMocks();
  process.env.GOOGLE_CLIENT_ID = 'mock-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'mock-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/oauth2/callback';
  delete process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET;
  (createAdminClient as jest.Mock).mockReturnValue(database(connected()).query);
  (createClient as jest.Mock).mockResolvedValue(database(connected()).query);
});

describe('getGoogleClientAdmin', () => {
  it('saves a refreshed token before handing the client out', async () => {
    const { query, update } = database(connected(1));
    (createAdminClient as jest.Mock).mockReturnValue(query);
    const fresh = { access_token: 'new-token', expiry_date: FAR_FUTURE };
    oauthClient().refreshAccessToken.mockResolvedValue({ credentials: fresh });

    await getGoogleClientAdmin('teacher-1');

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ access_token: 'new-token', expires_at: FAR_FUTURE })
    );
    expect(oauthClient().setCredentials).toHaveBeenLastCalledWith(fresh);
  });

  it('refuses an account that has not connected Google', async () => {
    (createAdminClient as jest.Mock).mockReturnValue(database(null).query);

    await expect(getGoogleClientAdmin('teacher-1')).rejects.toThrow('Google integration not found');
  });
});

describe('getCalendarEventsInRangeAdmin', () => {
  const from = new Date('2027-01-01T00:00:00Z');
  const to = new Date('2027-01-08T00:00:00Z');

  it('asks for the whole range, and for cancelled events only when told to', async () => {
    const list = jest.fn().mockResolvedValue({ data: { items: [{ id: 'event-1' }] } });
    calendarWith({ events: { list } });

    await expect(getCalendarEventsInRangeAdmin('teacher-1', from, to)).resolves.toEqual([
      { id: 'event-1' },
    ]);
    await getCalendarEventsInRangeAdmin('teacher-1', from, to, { includeCancelled: true });

    expect(list).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        showDeleted: false,
      })
    );
    expect(list).toHaveBeenNthCalledWith(2, expect.objectContaining({ showDeleted: true }));
  });

  it('reads an empty answer as no events', async () => {
    calendarWith({ events: { list: jest.fn().mockResolvedValue({ data: {} }) } });

    await expect(getCalendarEventsInRangeAdmin('teacher-1', from, to)).resolves.toEqual([]);
  });
});

describe('watchCalendar', () => {
  it('subscribes the address with the secret and returns the channel', async () => {
    process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET = 'mock-webhook-secret';
    const watch = jest
      .fn()
      .mockResolvedValue({ data: { id: 'channel', resourceId: 'resource', expiration: '1234' } });
    calendarWith({ events: { watch } });

    await expect(watchCalendar('teacher-1', 'https://app.test/hook')).resolves.toEqual({
      channelId: 'channel',
      resourceId: 'resource',
      expiration: 1234,
    });
    expect(watch.mock.calls[0][0].requestBody).toMatchObject({
      type: 'web_hook',
      address: 'https://app.test/hook',
      token: 'mock-webhook-secret',
    });
  });
});

describe('reconcileEventAttendee', () => {
  it('leaves the event with the one address given', async () => {
    const patch = jest.fn().mockResolvedValue({ data: {} });
    calendarWith({ events: { patch } });

    await reconcileEventAttendee('teacher-1', 'event-1', 'real@example.test');

    expect(patch).toHaveBeenCalledWith({
      calendarId: 'primary',
      eventId: 'event-1',
      requestBody: { attendees: [{ email: 'real@example.test' }] },
    });
  });
});
