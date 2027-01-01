/**
 * A calendar import writes lessons only for the teacher's own students
 * (OpenProject #4092), on the real dev database. `fetchAndSyncRecentEvents` is
 * what the Google webhook and the daily cron run; the bulk import asks the same
 * `resolveImportStudent`. Only Google's API is replaced (the events it returns).
 *
 * Fixture: seedTwoTeachers (A teaches A1, B teaches B1) plus `unlinked` (no
 * teacher), `former` (B's collaboration ended, with one imported lesson) and an
 * admin who also teaches. Every row carries `token`; cleanup deletes exactly those.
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

type FakeEvent = {
  id: string;
  status?: 'confirmed' | 'cancelled';
  summary: string;
  description: string;
  start: { dateTime: string };
  end: { dateTime: string };
  updated?: string;
  attendees: { email: string }[];
};

let mockEvents: FakeEvent[] = [];
jest.mock('@/lib/google', () => ({
  getCalendarEventsInRangeAdmin: jest.fn(async () => mockEvents),
}));

type Student = Omit<SeededUser, 'client'>;
type SyncResult = { success: boolean; [key: string]: unknown };

describeIfRls('calendar import: only the teacher’s own students', () => {
  let fx: TwoTeacherFixture;
  let sync: (userId: string) => Promise<SyncResult>;
  let unlinked: Student;
  let former: Student;
  let adminTeacher: Student;
  const users: Student[] = [];
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const eid = (name: string) => `rls-own-${name}-${token}`;
  const newcomer = `gcal-own-new-${token}@guitarcrm.local`;
  const start = new Date(Date.now() + 3 * 86_400_000);

  const event = (name: string, teacherEmail: string, guestEmail: string, hours = 0): FakeEvent => {
    const at = new Date(start.getTime() + hours * 3_600_000);
    return {
      id: eid(name),
      summary: `Guitar ${name}`,
      description: 'Booked via Powered by Calendly.com',
      start: { dateTime: at.toISOString() },
      end: { dateTime: new Date(at.getTime() + 45 * 60_000).toISOString() },
      updated: new Date().toISOString(),
      attendees: [{ email: teacherEmail }, { email: guestEmail }],
    };
  };
  const lessons = async (name: string) => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('id, teacher_id, student_id, status, scheduled_at')
      .eq('google_event_id', eid(name));
    expect(error).toBeNull();
    return data ?? [];
  };
  const activeLinks = async (teacherId: string, studentId: string) => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .select('source')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null);
    expect(error).toBeNull();
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    unlinked = await createRlsUser(fx.service, 'student', `own-unl-${token}`);
    former = await createRlsUser(fx.service, 'student', `own-former-${token}`);
    adminTeacher = await createRlsUser(fx.service, 'admin', `own-admin-${token}`, {
      is_teacher: true,
    });
    users.push(unlinked, former, adminTeacher);
    // B imported a lesson with `former` (server code starts the link), then ended it.
    const { error: oldError } = await fx.service.from('lessons').insert({
      teacher_id: fx.teacherB.id,
      student_id: former.id,
      title: `RLS own ${token}`,
      scheduled_at: start.toISOString(),
      status: 'SCHEDULED',
      google_event_id: eid('former-old'),
    });
    expect(oldError).toBeNull();
    const { error: endError } = await fx.service
      .from('teacher_student_links')
      // Ahead of this machine's clock, which may run behind the database's (ended_at >= created_at).
      .update({ ended_at: new Date(Date.now() + 60_000).toISOString() })
      .eq('teacher_id', fx.teacherB.id)
      .eq('student_id', former.id)
      .is('ended_at', null);
    expect(endError).toBeNull();

    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = env.supabaseUrl;
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = env.anonKey;
    process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY = env.serviceRoleKey;
    ({ fetchAndSyncRecentEvents: sync } = await import('./google-calendar-sync'));
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    const lessonsGone = await fx.service
      .from('lessons')
      .delete()
      .like('google_event_id', `%-${token}`);
    if (lessonsGone.error) failures.push(`lessons: ${lessonsGone.error.message}`);
    const { data: shadows } = await fx.service.from('profiles').select('id').eq('email', newcomer);
    const shadowIds = (shadows ?? []).map((row) => row.id);
    if (shadowIds.length > 0) {
      await fx.service.from('teacher_student_links').delete().in('student_id', shadowIds);
      const gone = await fx.service.from('profiles').delete().in('id', shadowIds);
      if (gone.error) failures.push(`shadow: ${gone.error.message}`);
    }
    for (const user of users) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  beforeEach(() => {
    mockEvents = [];
  });

  it.each([
    ["teacher A's student", 'theirs', () => fx.studentA1],
    ['a student nobody teaches', 'unlinked', () => unlinked],
    ["teacher B's former student", 'former', () => former],
  ])('teacher B importing %s writes no lesson and no link', async (_case, name, student) => {
    mockEvents = [event(name, fx.teacherB.email, student().email)];
    await expect(sync(fx.teacherB.userId)).resolves.toMatchObject({ success: true, count: 0 });
    expect(await lessons(name)).toEqual([]);
    expect(await activeLinks(fx.teacherB.id, student().id)).toEqual([]);
  });

  it('teacher B still imports their own active student', async () => {
    mockEvents = [event('own', fx.teacherB.email, fx.studentB1.email)];
    await expect(sync(fx.teacherB.userId)).resolves.toMatchObject({ count: 1 });
    expect(await lessons('own')).toMatchObject([
      { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id },
    ]);
  });

  it('an unknown address becomes a new student linked to teacher B, with the lesson', async () => {
    mockEvents = [event('new', fx.teacherB.email, newcomer)];
    await expect(sync(fx.teacherB.userId)).resolves.toMatchObject({ count: 1 });
    const [row] = await lessons('new');
    expect(row).toMatchObject({ teacher_id: fx.teacherB.id });
    expect(await activeLinks(fx.teacherB.id, row.student_id)).toEqual([{ source: 'created' }]);
  });

  it("an ended collaboration's lesson does not follow a moved event, but is cancelled with it", async () => {
    const [before] = await lessons('former-old');
    const moved = event('former-old', fx.teacherB.email, former.email, 5);
    mockEvents = [moved];
    await expect(sync(fx.teacherB.userId)).resolves.toMatchObject({ updated: 0 });
    const [kept] = await lessons('former-old');
    expect(new Date(kept.scheduled_at).getTime()).toBe(new Date(before.scheduled_at).getTime());

    mockEvents = [{ ...moved, status: 'cancelled' }];
    await expect(sync(fx.teacherB.userId)).resolves.toMatchObject({ cancelled: 1 });
    expect((await lessons('former-old'))[0].status).toBe('CANCELLED');
    expect(await activeLinks(fx.teacherB.id, former.id)).toEqual([]);
  });

  it('an admin who teaches imports a student nobody teaches, and the lesson links them', async () => {
    const student = await createRlsUser(fx.service, 'student', `own-adm-s-${token}`);
    users.push(student);
    mockEvents = [event('admin', adminTeacher.email, student.email)];
    await expect(sync(adminTeacher.userId)).resolves.toMatchObject({ count: 1 });
    expect(await lessons('admin')).toMatchObject([
      { teacher_id: adminTeacher.id, student_id: student.id },
    ]);
    expect(await activeLinks(adminTeacher.id, student.id)).toEqual([{ source: 'lesson' }]);
  });
});
