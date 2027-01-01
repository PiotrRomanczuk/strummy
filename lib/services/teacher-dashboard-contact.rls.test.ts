/**
 * The address the teacher's dashboard has for a student, on the real database.
 *
 * A student added without an account carries an internal
 * `shadow_…@placeholder.com` in `profiles.email` until they claim it, whether
 * or not the teacher typed a real address. "Needs attention" offered that as
 * "Reach out", so the teacher's mail went to a domain nobody here owns. Every
 * dashboard query must give the address the teacher typed, or none.
 *
 * The students are added through the real route, so the rows are the ones the
 * app really writes.
 */
import '@/tests/helpers/no-log-persist';

import { POST as addStudent } from '@/app/api/users/route';
import {
  actAs,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { getAtRiskStudents, getOverdueAssignments } from './teacher-dashboard-backfill-queries';
import { getTeacherDayLessons } from './teacher-dashboard-queries';

jest.mock('@/lib/auth/auth-event-logger', () => ({
  ...jest.requireActual('@/lib/auth/auth-event-logger'),
  logShadowUserCreated: jest.fn(),
  logInviteSent: jest.fn(),
}));

type Seen = { student: string | null; email: string | null };

describeIfRls('the address the teacher dashboard shows for a student', () => {
  let fx: TwoTeacherFixture;
  let inviteUserByEmail: jest.SpyInstance;
  const now = new Date();
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const typed = `rls-contact-${token}@${RLS_EMAIL_DOMAIN}`;
  const names = {
    none: `RLS contact none ${token}`,
    typed: `RLS contact typed ${token}`,
    account: `RLS contact account ${token}`,
  };
  const added: string[] = [];

  const add = async (fullName: string, inviteEmail?: string) => {
    const { status, json } = await readResponse<{ id: string }>(
      await addStudent(
        apiRequest('/api/users', { body: { email: '', full_name: fullName, inviteEmail } })
      )
    );
    expect(status).toBe(201);
    added.push(json.id);
    return json.id;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      is_development: false,
      full_name: names.account,
    });
    inviteUserByEmail = jest
      .spyOn(Object.getPrototypeOf(fx.service.auth.admin), 'inviteUserByEmail')
      .mockResolvedValue({ data: { user: null }, error: null });
    await actAs(fx.teacherA);
    const students = [await add(names.none), await add(names.typed, typed), fx.studentA1.id];
    const songId = await fx.seedSong('contact');
    for (const student_id of students) {
      const pair = { teacher_id: fx.teacherA.id, student_id };
      await seedRow(fx.service, 'student_repertoire', { student_id, song_id: songId });
      await seedRow(fx.service, 'assignments', {
        ...pair,
        title: `RLS contact ${token}`,
        due_date: '2026-01-10',
      });
      await seedRow(fx.service, 'lessons', { ...pair, scheduled_at: now.toISOString() });
    }
  }, 60_000);

  afterAll(async () => {
    inviteUserByEmail?.mockRestore();
    if (!fx) return;
    if (added.length > 0) await fx.service.from('profiles').delete().in('id', added);
    await fx.cleanup();
  });

  /** The right address of each of the three students. */
  const expected = (): Record<string, string | null> => ({
    [names.none]: null,
    [names.typed]: typed,
    [names.account]: fx.studentA1.email,
  });
  const byStudent = (rows: Seen[]) =>
    Object.fromEntries(rows.map(({ student, email }) => [student, email]));

  it.each<[string, (teacherId: string) => Promise<Seen[]>]>([
    [
      'needs attention: overdue homework',
      async (id) =>
        (await getOverdueAssignments(id, now)).map((a) => ({
          student: a.studentName,
          email: a.studentEmail,
        })),
    ],
    [
      'the plan of the day',
      async (id) =>
        (await getTeacherDayLessons(id, now)).map((l) => ({
          student: l.studentName,
          email: l.studentEmail,
        })),
    ],
  ])('%s', async (_name, read) => {
    expect(byStudent(await read(fx.teacherA.id))).toEqual(expected());
  });

  // Whether a student without an account can be "not practising" at all is that
  // query's own rule, tested with it. Here: whoever it lists has the right address.
  it('needs attention: no practice', async () => {
    // A student added today is not at risk yet, so the list is read a week later.
    const later = new Date(now.getTime() + 8 * 86_400_000);
    const listed = await getAtRiskStudents(fx.teacherA.id, later);
    const seen = byStudent(listed.map((s) => ({ ...s, student: s.name })));
    expect(seen).toHaveProperty([names.account], fx.studentA1.email);
    expect(expected()).toMatchObject(seen);
  });
});
