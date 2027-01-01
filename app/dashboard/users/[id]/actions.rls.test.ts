/**
 * The student card's read actions — the real server actions under real
 * sessions (`actAs`), on the dev stack (OpenProject #2835).
 *
 * Both actions read with the caller's client, but the explicit check
 * (`canReadStudent`) decides first: admin any student, teacher only a student
 * they teach now, student only themselves. Every row seeded here belongs to a
 * fixture lesson or student, and the song is the fixture's own, so
 * `cleanup()` removes them all.
 *
 * @see app/dashboard/users/[id]/actions.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getStudentAssignments, getStudentRepertoire } from './actions';

type Login = { email: string; password: string; id: string; userId: string };
const FORBIDDEN = { error: 'Forbidden' };

describeIfRls('student card actions — only who may read the student, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  let songId: string;
  let assignmentId: string;

  const both = (studentId: string) =>
    Promise.all([getStudentRepertoire(studentId), getStudentAssignments(studentId)]);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    admin = await createRlsUser(fx.service, 'admin', `card-${tag}`);
    songId = await fx.seedSong('card');
    await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonA.id, song_id: songId });
    assignmentId = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `RLS card ${tag}`,
    });
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('an anonymous caller is refused', async () => {
    actAsAnonymous();
    expect(await both(fx.studentA1.id)).toEqual([
      { error: 'Unauthorized' },
      { error: 'Unauthorized' },
    ]);
  });

  it('a malformed id is refused before any query', async () => {
    await actAs(fx.teacherA);
    expect(await both('not-a-uuid')).toEqual([
      { error: 'Invalid student id' },
      { error: 'Invalid student id' },
    ]);
  });

  it('teacher A reads their own student', async () => {
    await actAs(fx.teacherA);
    const [repertoire, assignments] = await both(fx.studentA1.id);
    expect(repertoire).toEqual([expect.objectContaining({ songId })]);
    expect(assignments).toEqual([expect.objectContaining({ id: assignmentId })]);
  });

  it("teacher B is refused on teacher A's student", async () => {
    await actAs(fx.teacherB);
    expect(await both(fx.studentA1.id)).toEqual([FORBIDDEN, FORBIDDEN]);
  });

  it('a student reads themselves, not another student', async () => {
    await actAs(fx.studentA1);
    const [repertoire, assignments] = await both(fx.studentA1.id);
    expect(repertoire).toEqual([expect.objectContaining({ songId })]);
    expect(assignments).toEqual([expect.objectContaining({ id: assignmentId })]);

    await actAs(fx.studentB1);
    expect(await both(fx.studentA1.id)).toEqual([FORBIDDEN, FORBIDDEN]);
  });

  it('an admin reads any student', async () => {
    await actAs(admin);
    const [repertoire, assignments] = await both(fx.studentA1.id);
    expect(repertoire).toEqual([expect.objectContaining({ songId })]);
    expect(assignments).toEqual([expect.objectContaining({ id: assignmentId })]);
  });
});
