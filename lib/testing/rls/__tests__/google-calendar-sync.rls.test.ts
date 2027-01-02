/**
 * Google Calendar → lessons on the real dev database (#1201, #1202, #1264).
 *
 * `fetchAndSyncRecentEvents` is what the Google webhook and the daily cron run.
 * Only Google's HTTP API is replaced (the events it returns); the admin client,
 * the profile lookups, the unique `google_event_id` and the status guards are
 * the real ones. The teacher is a seeded account, so `profiles.id` and the
 * auth id are different values, as for every account made since S2.
 */

import '@/tests/helpers/no-log-persist';
import { createServiceClient, createRlsUser, describeIfRls } from '../index';
import { readRlsEnv } from '../env';

type FakeEvent = {
  id: string;
  status?: 'confirmed' | 'cancelled';
  summary: string;
  description: string;
  start: { dateTime: string };
  end: { dateTime: string };
  updated?: string;
  attendees?: { email: string; displayName?: string }[];
};

/** Google may send a deleted event as no more than its id and status. */
type DeletedEvent = { id: string; status: 'cancelled' };

let mockEvents: (FakeEvent | DeletedEvent)[] = [];
jest.mock('@/lib/google', () => ({
  getCalendarEventsInRangeAdmin: jest.fn(async () => mockEvents),
}));

const HOUR = 3_600_000;
const inDays = (days: number, hour = 0) => new Date(Date.now() + days * 24 * HOUR + hour * HOUR);

describeIfRls('Google Calendar sync — real database', () => {
  const service = createServiceClient();
  const token = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const eid = (name: string) => `rls-gcal-${name}-${token}`;
  const mail = (name: string) => `gcal-${name}-${token}@guitarcrm.local`;

  type Seeded = Awaited<ReturnType<typeof createRlsUser>>;
  let teacher: Seeded & { email: string };
  let otherTeacher: Seeded;
  let student: Seeded;
  let parent: Seeded;
  let child: Seeded;
  let sync: (userId: string) => Promise<{ success: boolean; [key: string]: unknown }>;

  const event = (name: string, daysAhead: number, attendeeEmail: string, extra = {}): FakeEvent => {
    const start = inDays(daysAhead, 10);
    return {
      id: eid(name),
      summary: `Guitar ${name}`,
      description: 'Booked via Powered by Calendly.com',
      start: { dateTime: start.toISOString() },
      end: { dateTime: new Date(start.getTime() + 45 * 60_000).toISOString() },
      updated: new Date().toISOString(),
      attendees: [{ email: teacher.email }, { email: attendeeEmail, displayName: `Guest ${name}` }],
      ...extra,
    };
  };

  async function lesson(name: string) {
    const { data, error } = await service
      .from('lessons')
      .select('id, status, scheduled_at, duration_minutes, student_id, teacher_id, google_event_id')
      .eq('google_event_id', eid(name));
    if (error) throw new Error(error.message);
    return data ?? [];
  }

  beforeAll(async () => {
    teacher = await createRlsUser(service, 'teacher', `gcal-t-${token}`);
    otherTeacher = await createRlsUser(service, 'teacher', `gcal-o-${token}`);
    student = await createRlsUser(service, 'student', `gcal-s-${token}`);
    parent = await createRlsUser(service, 'student', `gcal-p-${token}`, {
      is_student: false,
      is_parent: true,
    });
    child = await createRlsUser(service, 'student', `gcal-c-${token}`, { parent_id: parent.id });
    // An import writes lessons only for the teacher's own students (#4092).
    for (const own of [student, child]) {
      const { error } = await service.rpc('ensure_teacher_student_link', {
        p_teacher_id: teacher.id,
        p_student_id: own.id,
      });
      if (error) throw new Error(error.message);
    }

    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = env.supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY = env.serviceRoleKey;
    ({ fetchAndSyncRecentEvents: sync } = await import('@/lib/services/google-calendar-sync'));
  }, 60_000);

  afterAll(async () => {
    await service.from('lessons').delete().like('google_event_id', `%-${token}`);
    // Shadow students the sync made carry the token in their address.
    await service.from('profiles').delete().like('invite_email', `%${token}%`);
    const users = [teacher, otherTeacher, student, parent, child].filter(Boolean);
    // The child references the parent: delete it first.
    for (const user of users.reverse()) await service.auth.admin.deleteUser(user.userId);
  }, 60_000);

  beforeEach(() => {
    mockEvents = [];
  });

  it('imports a calendar event as a lesson of the teacher’s profile id, once', async () => {
    mockEvents = [event('new', 3, mail('newcomer'))];
    const first = await sync(teacher.userId);
    const second = await sync(teacher.userId);

    expect(first).toMatchObject({ success: true, count: 1 });
    expect(second).toMatchObject({ success: true, count: 0 });
    const rows = await lesson('new');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      teacher_id: teacher.id,
      status: 'SCHEDULED',
      duration_minutes: 45,
    });
    const { data: students } = await service
      .from('profiles')
      .select('id, full_name, is_shadow, is_student')
      .eq('invite_email', mail('newcomer'));
    expect(students).toHaveLength(1);
    expect(students?.[0]).toMatchObject({
      id: rows[0].student_id,
      full_name: 'Guest new',
      is_shadow: true,
    });
  });

  it('imports a lesson that already took place as scheduled, for the teacher to confirm', async () => {
    mockEvents = [event('past', -3, student.email)];
    expect(await sync(teacher.userId)).toMatchObject({ success: true, count: 1 });
    expect(await lesson('past')).toMatchObject([{ status: 'SCHEDULED', duration_minutes: 45 }]);
  });

  it('puts the lesson on the known student without creating a profile', async () => {
    mockEvents = [event('known', 4, student.email)];
    await sync(teacher.userId);
    expect((await lesson('known'))[0].student_id).toBe(student.id);
  });

  it('puts a parent’s booking on the only child, never on the parent', async () => {
    mockEvents = [event('parent', 5, parent.email)];
    await sync(teacher.userId);
    expect((await lesson('parent'))[0].student_id).toBe(child.id);
  });

  it('leaves an event with two unknown guests for the teacher and creates no lesson or profile', async () => {
    const two = event('two', 6, mail('guest-a'));
    two.attendees?.push({ email: mail('guest-b') });
    mockEvents = [two];
    const result = await sync(teacher.userId);
    expect(result).toMatchObject({ success: true, count: 0, skipped: 1 });
    expect(await lesson('two')).toHaveLength(0);
    const { data } = await service
      .from('profiles')
      .select('id')
      .like('invite_email', `%guest-%${token}%`);
    expect(data).toHaveLength(0);
  });

  it('moves a scheduled lesson with its event and follows a new length', async () => {
    mockEvents = [event('move', 7, mail('mover'))];
    await sync(teacher.userId);
    const moved = event('move', 8, mail('mover'), { updated: inDays(0, 2).toISOString() });
    moved.end = {
      dateTime: new Date(new Date(moved.start.dateTime).getTime() + 30 * 60_000).toISOString(),
    };
    mockEvents = [moved];
    const result = await sync(teacher.userId);

    // Counted as moved only: neither imported again nor skipped.
    expect(result).toMatchObject({ count: 0, updated: 1, skipped: 0 });
    const [row] = await lesson('move');
    expect(new Date(row.scheduled_at).toISOString()).toBe(
      new Date(moved.start.dateTime).toISOString()
    );
    expect(row.duration_minutes).toBe(30);
  });

  it('keeps a lesson saved in Strummy after the event last changed', async () => {
    mockEvents = [event('stale', 9, mail('stale'))];
    await sync(teacher.userId);
    const [before] = await lesson('stale');
    // The teacher edits in Strummy now; Google still holds the old event.
    await service.from('lessons').update({ notes: 'edited in Strummy' }).eq('id', before.id);
    const older = event('stale', 12, mail('stale'), { updated: inDays(-1).toISOString() });
    mockEvents = [older];
    await sync(teacher.userId);
    const [after] = await lesson('stale');
    expect(new Date(after.scheduled_at).getTime()).toBe(new Date(before.scheduled_at).getTime());
  });

  it('cancels the scheduled lesson of a cancelled event, not a completed one', async () => {
    mockEvents = [event('gone', 10, mail('gone')), event('held', 11, mail('held'))];
    await sync(teacher.userId);
    const [held] = await lesson('held');
    await service.from('lessons').update({ status: 'COMPLETED' }).eq('id', held.id);

    mockEvents = [
      { id: eid('gone'), status: 'cancelled' },
      { ...event('held', 11, mail('held')), status: 'cancelled' },
    ];
    const result = await sync(teacher.userId);

    expect(result).toMatchObject({ count: 0, updated: 0, cancelled: 1, skipped: 0 });
    expect((await lesson('gone'))[0].status).toBe('CANCELLED');
    expect((await lesson('held'))[0].status).toBe('COMPLETED');
  });

  it('does not touch another teacher’s lesson, whatever event id the calendar reports', async () => {
    const { data: theirs, error } = await service
      .from('lessons')
      .insert({
        teacher_id: otherTeacher.id,
        student_id: student.id,
        scheduled_at: inDays(13, 10).toISOString(),
        duration_minutes: 60,
        status: 'SCHEDULED',
        google_event_id: eid('foreign'),
      })
      .select('id, scheduled_at')
      .single();
    if (error || !theirs) throw new Error(error?.message ?? 'seed failed');

    mockEvents = [{ ...event('foreign', 20, student.email), status: 'cancelled' }];
    expect(await sync(teacher.userId)).toMatchObject({ cancelled: 0 });
    mockEvents = [event('foreign', 20, student.email)];
    await sync(teacher.userId);

    const [row] = await lesson('foreign');
    expect(row).toMatchObject({ status: 'SCHEDULED', teacher_id: otherTeacher.id });
    expect(new Date(row.scheduled_at).getTime()).toBe(new Date(theirs.scheduled_at).getTime());
  });

  it('reports failure for a Google account with no profile and writes nothing', async () => {
    const result = await sync('00000000-0000-4000-8000-000000000000');
    expect(result).toMatchObject({ success: false });
  });
});
