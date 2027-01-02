/** @jest-environment node */
/**
 * The bulk import's stream, on the real dev database: which events become
 * lessons, as the teacher sees them. Only Google and the session are replaced;
 * the student rule (`resolveImportStudent`) and the inserts run for real.
 * Every row carries `token`; cleanup deletes exactly those.
 */
import '@/tests/helpers/no-log-persist';
import {
  createRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/google', () => ({ getGoogleClient: jest.fn(async () => ({})) }));
jest.mock('@/lib/services/billing/billing-queries', () => ({
  getBillingSettings: jest.fn(async () => ({ billingStartOn: null })),
}));
jest.mock('@/lib/calendar/calendar-utils', () => ({
  ...jest.requireActual('@/lib/calendar/calendar-utils'),
  isGuitarLesson: () => true,
}));

let mockEvents: unknown[] = [];
jest.mock('googleapis', () => ({
  google: {
    calendar: () => ({ events: { list: async () => ({ data: { items: mockEvents } }) } }),
  },
}));

type StreamEvent = { type: string; [key: string]: unknown };
type Student = Omit<SeededUser, 'client'>;

describeIfRls('POST /api/calendar/sync/stream: only the teacher’s own students', () => {
  let fx: TwoTeacherFixture;
  let unlinked: Student;
  let adminTeacher: Student;
  let post: (request: Request) => Promise<Response>;
  const users: Student[] = [];
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const eid = (name: string) => `rls-stream-${name}-${token}`;

  const signIn = (who: Student, isAdmin: boolean) =>
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: who.userId, email: who.email },
      profileId: who.id,
      isAdmin,
      isTeacher: true,
    });

  const HOUR = {
    start: { dateTime: '2031-01-10T16:00:00Z' },
    end: { dateTime: '2031-01-10T17:00:00Z' },
  };
  const ALL_DAY = { start: { date: '2031-01-10' }, end: { date: '2031-01-11' } };

  const runImport = async (
    name: string,
    guestEmail: string,
    slot: typeof HOUR | typeof ALL_DAY = HOUR
  ): Promise<StreamEvent[]> => {
    mockEvents = [
      {
        id: eid(name),
        summary: `Guitar ${name}`,
        ...slot,
        attendees: [{ email: guestEmail }],
      },
    ];
    const text = await (
      await post(
        new Request('http://localhost/api/calendar/sync/stream', {
          method: 'POST',
          body: JSON.stringify({ startDate: '2031-01-01', endDate: '2031-01-20' }),
        })
      )
    ).text();
    return text
      .split('\n\n')
      .filter((chunk) => chunk.startsWith('data: '))
      .map((chunk) => JSON.parse(chunk.slice(6)) as StreamEvent);
  };

  const lessons = async (name: string) => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('teacher_id, student_id')
      .eq('google_event_id', eid(name));
    expect(error).toBeNull();
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    unlinked = await createRlsUser(fx.service, 'student', `stream-unl-${token}`);
    adminTeacher = await createRlsUser(fx.service, 'admin', `stream-admin-${token}`, {
      is_teacher: true,
    });
    users.push(unlinked, adminTeacher);
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = env.supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY = env.serviceRoleKey;
    ({ POST: post } = await import('./route'));
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    const gone = await fx.service.from('lessons').delete().like('google_event_id', `%-${token}`);
    if (gone.error) failures.push(`lessons: ${gone.error.message}`);
    for (const user of users) {
      await fx.service.from('teacher_student_links').delete().eq('student_id', user.id);
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it('skips an event whose student the teacher does not teach, with the fixed reason', async () => {
    signIn(fx.teacherB, false);
    const events = await runImport('theirs', fx.studentA1.email);
    expect(await lessons('theirs')).toEqual([]);
    expect(events).toContainEqual({
      type: 'event_skipped',
      eventId: eid('theirs'),
      title: 'Guitar theirs',
      reason: 'The student is not yours — an admin assigns them to a teacher',
    });
    expect(events.at(-1)).toMatchObject({
      type: 'complete',
      results: { imported: 0, skipped: 1, errors: 0 },
    });
  });

  it('skips an all-day event of an own student: it has no lesson hour', async () => {
    signIn(fx.teacherB, false);
    const events = await runImport('allday', fx.studentB1.email, ALL_DAY);
    expect(events.at(-1)).toMatchObject({
      type: 'complete',
      results: { imported: 0, skipped: 1, errors: 0 },
    });
    expect(await lessons('allday')).toEqual([]);
  });

  it("imports the teacher's own student; an admin also imports one nobody teaches", async () => {
    signIn(fx.teacherB, false);
    expect((await runImport('own', fx.studentB1.email)).at(-1)).toMatchObject({
      results: { imported: 1, skipped: 0 },
    });
    expect(await lessons('own')).toEqual([
      { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id },
    ]);

    signIn(adminTeacher, true);
    expect((await runImport('admin', unlinked.email)).at(-1)).toMatchObject({
      results: { imported: 1, skipped: 0 },
    });
    expect(await lessons('admin')).toEqual([
      { teacher_id: adminTeacher.id, student_id: unlinked.id },
    ]);
  });
});
