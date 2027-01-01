/**
 * What an AI prompt is filled with about the caller, read from the real
 * database: their own lessons and homework, and no contact details (free
 * models may log prompts). About one student: context-fetcher.student.rls.test.ts.
 *
 * An admin who also teaches is the strict case: the read policies show them
 * everybody's rows, so only the fetcher's own filter keeps other teachers'
 * out. That filter takes the profile id, not the auth id.
 *
 * @see lib/ai/registry/context-fetcher.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { fetchContextData } from './context-fetcher';
import type { AgentContext } from './types';

const PHONE = '+48 555 010 203';
const SCOPED_KEYS = ['recentLessons', 'lessonHistory', 'assignmentHistory'];

describeIfRls('fetchContextData — whose data reaches a prompt', () => {
  let fx: TwoTeacherFixture;
  let adminTeacher: SeededUser;
  /** Lesson and homework ids, newest first. */
  const own: Record<'teacherA' | 'adminTeacher', Record<string, string[]>> = {
    teacherA: {},
    adminTeacher: {},
  };

  const fetchAs = async (user: SeededUser, key: string, over: Partial<AgentContext> = {}) => {
    await actAs(user);
    return fetchContextData(key, {
      userId: user.userId,
      profileId: user.id,
      userRole: 'teacher',
      sessionId: 'session_1',
      requestId: 'req_1',
      timestamp: new Date(),
      contextData: {},
      ...over,
    });
  };
  const idsFor = async (user: SeededUser, key: string, over: Partial<AgentContext> = {}) =>
    ((await fetchAs(user, key, over)) as { id: string }[]).map((row) => row.id);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    adminTeacher = await createSignedInRlsUser(fx.service, 'admin', 'context', {
      is_teacher: true,
    });
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { phone: PHONE });
    }
    const homework = (teacher_id: string, student_id: string, created_at: string) =>
      seedRow(fx.service, 'assignments', { teacher_id, student_id, title: 'RLS', created_at });
    const pair = { student_id: fx.studentA1.id, title: 'RLS context lesson' };
    const older = { ...pair, scheduled_at: '2026-01-01T10:00:00Z' };
    for (const [key, teacher_id] of [
      ['teacherA', fx.teacherA.id],
      ['adminTeacher', adminTeacher.id],
    ] as const) {
      const past = await seedRow(fx.service, 'lessons', { ...older, teacher_id });
      const newer = { ...pair, teacher_id, scheduled_at: '2026-02-01T10:00:00Z' };
      const lessons = [await seedRow(fx.service, 'lessons', newer), past];
      if (key === 'teacherA') lessons.unshift(fx.lessonA.id);
      const first = await homework(teacher_id, fx.studentA1.id, '2026-01-01T10:00:00Z');
      const second = await homework(teacher_id, fx.studentA1.id, '2026-02-01T10:00:00Z');
      own[key] = {
        recentLessons: lessons,
        lessonHistory: lessons,
        assignmentHistory: [second, first],
      };
    }
    await homework(fx.teacherB.id, fx.studentB1.id, '2026-03-01T10:00:00Z');
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    const removed = adminTeacher && (await fx.service.auth.admin.deleteUser(adminTeacher.userId));
    if (removed?.error) failures.push(`admin: ${removed.error.message}`);
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it.each(SCOPED_KEYS)('%s: only what the caller teaches, newest first', async (key) => {
    expect(await idsFor(fx.teacherA, key)).toEqual(own.teacherA[key]);
    expect(await idsFor(adminTeacher, key)).toEqual(own.adminTeacher[key]);
  });

  it.each(SCOPED_KEYS)('%s: without a profile id, still the own rows', async (key) => {
    expect(await idsFor(fx.teacherA, key, { profileId: '' })).toEqual(own.teacherA[key]);
  });

  it('currentUser is the caller', async () => {
    expect(await fetchAs(fx.teacherA, 'currentUser')).toEqual({
      full_name: expect.stringContaining('RLS teacher a-'),
      is_admin: false,
      is_teacher: true,
      is_student: false,
    });
  });

  it.each(['currentUser', 'currentStudent', 'studentData'])(
    '%s carries a name and no e-mail or phone',
    async (key) => {
      const about: Partial<AgentContext> = {
        entityType: 'student',
        entityId: fx.studentA1.id,
        contextData: { studentIds: [fx.studentA1.id] },
      };
      const prompt = JSON.stringify(await fetchAs(fx.teacherA, key, about));
      expect(prompt).toContain('"full_name":"RLS ');
      for (const contact of [PHONE, fx.teacherA.email, fx.studentA1.email]) {
        expect(prompt).not.toContain(contact);
      }
      expect(prompt).not.toMatch(/email|phone/);
    }
  );
});
