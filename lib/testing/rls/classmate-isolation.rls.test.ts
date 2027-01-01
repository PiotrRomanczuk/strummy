/**
 * Two students of the SAME teacher: neither reads anything of the other's.
 *
 * `core-tables.rls.test.ts` compares students of different teachers, so a policy
 * loosened to "rows of anyone who shares my teacher" would pass there.
 */
import {
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

const TABLES = ['lessons', 'assignments', 'practice_sessions', 'student_repertoire'] as const;
type Ids = Record<(typeof TABLES)[number], string>;

describeIfRls('students of one teacher do not see each other', () => {
  let fx: TwoTeacherFixture;
  let classmate: SeededUser | undefined;
  let own: Ids;
  let theirs: Ids;

  const seedFor = async (studentId: string, songId: string): Promise<Ids> => {
    const pair = { teacher_id: fx.teacherA.id, student_id: studentId };
    return {
      lessons: await seedRow(fx.service, 'lessons', {
        ...pair,
        title: 'RLS classmate lesson',
        scheduled_at: new Date().toISOString(),
      }),
      assignments: await seedRow(fx.service, 'assignments', { ...pair, title: 'RLS classmate' }),
      // Before the practice: logging it would create the same row by trigger.
      student_repertoire: await seedRow(fx.service, 'student_repertoire', {
        student_id: studentId,
        song_id: songId,
      }),
      practice_sessions: await seedRow(fx.service, 'practice_sessions', {
        student_id: studentId,
        song_id: songId,
        duration_minutes: 20,
      }),
    };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    classmate = await createSignedInRlsUser(fx.service, 'student', 'classmate');
    const songId = await fx.seedSong('classmates');
    own = await seedFor(fx.studentA1.id, songId);
    theirs = await seedFor(classmate.id, songId);
  }, 30_000);

  afterAll(async () => {
    if (classmate) {
      const { error } = await fx.service.auth.admin.deleteUser(classmate.userId);
      if (error) throw new Error(`delete classmate: ${error.message}`);
    }
    await fx?.cleanup();
  });

  it.each(TABLES)('%s: only the own row', async (table) => {
    const pair = [own[table], theirs[table]];
    // The teacher reads both, so the rows exist and hang under one teacher.
    const teacher = await fx.teacherA.client.from(table).select('id').in('id', pair);
    expect(teacher.error).toBeNull();
    expect((teacher.data ?? []).map((row) => row.id).sort()).toEqual([...pair].sort());

    const student = await fx.studentA1.client.from(table).select('id').in('id', pair);
    expect(student.error).toBeNull();
    expect(student.data).toEqual([{ id: own[table] }]);
  });

  it('profiles: only the own profile', async () => {
    const pair = [fx.studentA1.id, classmate!.id];
    const { data, error } = await fx.studentA1.client.from('profiles').select('id').in('id', pair);
    expect(error).toBeNull();
    expect(data).toEqual([{ id: fx.studentA1.id }]);
  });
});
