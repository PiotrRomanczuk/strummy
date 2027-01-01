/**
 * Google Calendar push notification → lesson, on the real dev database (#1201).
 *
 * The route is called as Google calls it: channel headers plus the shared
 * token. The subscription row is real, so the channel → teacher lookup, the
 * admin client and the lesson insert all run for real. Only Google's event
 * list is replaced.
 */

import '@/tests/helpers/no-log-persist';
import { NextRequest } from 'next/server';

import { createRlsUser, createServiceClient, describeIfRls } from '../index';
import { readRlsEnv } from '../env';

const pending: Promise<unknown>[] = [];
jest.mock('next/server', () => ({
  ...jest.requireActual('next/server'),
  // `after` needs a request scope; here the work is kept so the test can await it.
  after: (task: () => unknown) => void pending.push(Promise.resolve(task())),
}));

const mockList = jest.fn();
jest.mock('@/lib/google', () => ({
  getCalendarEventsInRangeAdmin: (...args: unknown[]) => mockList(...args),
}));

// Built at run time so secret scanners do not read it as a real secret.
const SECRET = ['rls', 'gcal', String(Date.now())].join('-');

describeIfRls('Google Calendar webhook — real database', () => {
  const service = createServiceClient();
  const token = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const channelId = `rls-channel-${token}`;
  const resourceId = `rls-resource-${token}`;
  const eventId = `rls-gcal-hook-${token}`;
  const guest = `gcal-hook-guest-${token}@guitarcrm.local`;
  const savedEnv = { ...process.env };

  let teacher: Awaited<ReturnType<typeof createRlsUser>>;
  let POST: (req: NextRequest) => Promise<Response>;

  const call = async (headers: Record<string, string>) => {
    const res = await POST(
      new NextRequest('http://localhost/api/webhooks/google-calendar', { method: 'POST', headers })
    );
    await Promise.all(pending.splice(0));
    return { status: res.status, json: (await res.json()) as { status?: string } };
  };
  const valid = {
    'x-goog-channel-id': channelId,
    'x-goog-resource-id': resourceId,
    'x-goog-resource-state': 'exists',
    'x-goog-channel-token': SECRET,
  };
  const lessons = async () =>
    (await service.from('lessons').select('id, teacher_id').eq('google_event_id', eventId)).data ??
    [];

  beforeAll(async () => {
    process.env.GOOGLE_CALENDAR_WEBHOOK_SECRET = SECRET;
    teacher = await createRlsUser(service, 'teacher', `gcal-hook-${token}`);
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = env.supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY = env.serviceRoleKey;
    const sub = await service.from('webhook_subscriptions').insert({
      user_id: teacher.userId,
      provider: 'google_calendar',
      channel_id: channelId,
      resource_id: resourceId,
      expiration: Date.now() + 86_400_000,
    });
    if (sub.error) throw new Error(`subscription seed failed: ${sub.error.message}`);
    const start = new Date(Date.now() + 2 * 86_400_000);
    mockList.mockResolvedValue([
      {
        id: eventId,
        summary: 'Guitar hook',
        description: 'Powered by Calendly.com',
        start: { dateTime: start.toISOString() },
        end: { dateTime: new Date(start.getTime() + 3_600_000).toISOString() },
        attendees: [{ email: teacher.email }, { email: guest, displayName: 'Hook Guest' }],
      },
    ]);
    ({ POST } = await import('@/app/api/webhooks/google-calendar/route'));
  }, 60_000);

  afterAll(async () => {
    await service.from('lessons').delete().eq('google_event_id', eventId);
    await service.from('profiles').delete().eq('invite_email', guest);
    await service.from('webhook_subscriptions').delete().eq('channel_id', channelId);
    if (teacher) await service.auth.admin.deleteUser(teacher.userId);
    process.env = savedEnv;
  }, 60_000);

  it('refuses a notification with a wrong token and imports nothing', async () => {
    const res = await call({ ...valid, 'x-goog-channel-token': 'guess' });
    expect(res.status).toBe(401);
    expect(mockList).not.toHaveBeenCalled();
    expect(await lessons()).toHaveLength(0);
  });

  it('acknowledges the sync handshake without syncing', async () => {
    const res = await call({ ...valid, 'x-goog-resource-state': 'sync' });
    expect(res).toMatchObject({ status: 200, json: { status: 'ok' } });
    expect(mockList).not.toHaveBeenCalled();
  });

  it('ignores a channel nobody subscribed, with 200 so Google stops retrying', async () => {
    const res = await call({ ...valid, 'x-goog-channel-id': `unknown-${token}` });
    expect(res).toMatchObject({ status: 200, json: { status: 'ignored' } });
    expect(mockList).not.toHaveBeenCalled();
  });

  it('imports the event as the subscribed teacher’s lesson, and a repeated push adds no second one', async () => {
    const first = await call(valid);
    const second = await call(valid);

    expect(first).toMatchObject({ status: 200, json: { status: 'processed' } });
    expect(second.json.status).toBe('processed');
    expect(mockList).toHaveBeenCalledWith(teacher.userId, expect.any(Date), expect.any(Date), {
      includeCancelled: true,
    });
    const rows = await lessons();
    expect(rows).toHaveLength(1);
    expect(rows[0].teacher_id).toBe(teacher.id);
  });

  it('syncs the subscribed teacher on a "not_exists" notification too', async () => {
    mockList.mockClear();
    const res = await call({ ...valid, 'x-goog-resource-state': 'not_exists' });

    expect(res).toMatchObject({ status: 200, json: { status: 'processed' } });
    expect(mockList).toHaveBeenCalledTimes(1);
    expect(mockList.mock.calls[0][0]).toBe(teacher.userId);
  });
});
