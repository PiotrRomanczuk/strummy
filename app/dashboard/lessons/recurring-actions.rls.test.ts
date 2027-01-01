/**
 * "Repeat weekly" on the real database: the real server action under real sessions,
 * read back with the service role. The series is one insert, so it is saved whole
 * or not at all. The mocked suite beside this one checks what the action sends; the
 * dates themselves have their own suite (lib/lessons/recurring-dates.test.ts).
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { generateRecurringLessons } from './recurring-actions';

type Login = { email: string; password: string; id: string; userId: string };
type Input = Parameters<typeof generateRecurringLessons>[0];

const WEEK = 7 * 24 * 60 * 60 * 1000;
const STAFF_ONLY = 'Only admins and teachers can create lessons';

describeIfRls('generateRecurringLessons on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: Login;
  let songs: string[];

  /** Four Tuesdays in November and December: no clock change between them. */
  const series = (values: Partial<Input> = {}): Input => ({
    studentId: fx.studentA1.id,
    dayOfWeek: 2,
    time: '17:00',
    weeks: 4,
    startDate: '2031-11-18T16:00:00.000Z',
    titleTemplate: 'RLS seria',
    ...values,
  });

  const saved = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('*, lesson_songs(song_id, status)')
      .eq('title', 'RLS seria')
      .in('teacher_id', [fx.teacherA.id, fx.teacherB.id, demoTeacher.id])
      .order('scheduled_at');
    expect(error).toBeNull();
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoTeacher = await createRlsUser(fx.service, 'teacher', `demo-series-${Date.now()}`);
    songs = [await fx.seedSong('series-1'), await fx.seedSong('series-2')];
  }, 60_000);

  afterEach(async () => {
    const ids = (await saved()).map((lesson) => lesson.id);
    await fx.service.from('lessons').delete().in('id', ids);
  });

  // What is left goes with the accounts.
  afterAll(async () => {
    if (demoTeacher) await fx.service.auth.admin.deleteUser(demoTeacher.userId);
    await fx?.cleanup();
  });

  it('saves a lesson a week with everything the form sent, numbered after the earlier ones', async () => {
    const { data: earlier } = await fx.service
      .from('lessons')
      .select('lesson_teacher_number')
      .eq('student_id', fx.studentA1.id);
    const last = Math.max(0, ...(earlier ?? []).map((row) => row.lesson_teacher_number));
    const form = { durationMinutes: 45, format: 'video', notes: 'Kapodaster', status: 'SCHEDULED' };
    await actAs(fx.teacherA);

    const result = await generateRecurringLessons(series({ ...form, songIds: songs } as Input));

    const rows = await saved();
    expect(rows).toHaveLength(4);
    expect(result).toEqual({
      created: 4,
      lessons: rows.map(({ id, scheduled_at }) => ({ id, scheduled_at })),
    });
    rows.forEach((row, week) => {
      expect(row).toMatchObject({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        lesson_teacher_number: last + 1 + week,
        duration_minutes: 45,
        format: 'video',
        notes: 'Kapodaster',
        status: 'SCHEDULED',
      });
      expect(Date.parse(row.scheduled_at) - Date.parse(rows[0].scheduled_at)).toBe(week * WEEK);
      expect(row.lesson_songs).toHaveLength(2);
      expect(row.lesson_songs).toEqual(
        expect.arrayContaining(songs.map((song_id) => ({ song_id, status: 'to_learn' })))
      );
    });
    expect(revalidatedPaths).toContain('/dashboard/lessons');
  });

  it('keeps the series and warns when its songs are refused', async () => {
    await actAs(fx.teacherA);
    await expect(generateRecurringLessons(series({ songIds: [randomUUID()] }))).resolves.toEqual({
      created: 4,
      lessons: expect.any(Array),
      warnings: ['songs_not_saved'],
    });
    expect((await saved()).map((row) => row.lesson_songs)).toEqual([[], [], [], []]);
  });

  it('saves both of two series sent at the same moment, each lesson with its own number', async () => {
    await actAs(fx.teacherA);
    const other = series({ startDate: '2031-11-20T16:00:00.000Z' });
    const results = await Promise.all([
      generateRecurringLessons(series()),
      generateRecurringLessons(other),
    ]);
    expect(results).toMatchObject([{ created: 4 }, { created: 4 }]);
    expect(new Set((await saved()).map((row) => row.lesson_teacher_number)).size).toBe(8);
  });

  it('the student sees the whole series, another student none of it', async () => {
    await actAs(fx.teacherA);
    await generateRecurringLessons(series());
    const seenBy = async (client: typeof fx.service) =>
      (await client.from('lessons').select('id').eq('title', 'RLS seria')).data;
    expect(await seenBy(fx.studentA1.client)).toHaveLength(4);
    expect(await seenBy(fx.studentB1.client)).toEqual([]);
  });

  it.each([
    ['another teacher for this student', () => actAs(fx.teacherB), {}, expect.any(String)],
    ['the student', () => actAs(fx.studentA1), {}, STAFF_ONLY],
    ['a signed-out visitor', async () => actAsAnonymous(), {}, 'Unauthorized'],
    ['a demo account', () => actAs(demoTeacher), {}, TEST_ACCOUNT_MUTATION_ERROR],
    // The database allows 15 to 180 minutes; not even the first lesson stays.
    [
      'a length the database does not allow',
      () => actAs(fx.teacherA),
      { durationMinutes: 10 },
      expect.any(String),
    ],
  ])('refuses %s and saves nothing', async (_what, signIn, values, error) => {
    await signIn();
    await expect(generateRecurringLessons(series(values))).resolves.toEqual({ error });
    expect(await saved()).toEqual([]);
  });
});
