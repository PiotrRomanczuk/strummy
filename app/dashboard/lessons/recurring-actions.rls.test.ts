/**
 * "Repeat weekly" on the real database: the real server action under real sessions,
 * read back with the service role. The series is one insert, so it is saved whole
 * or not at all. Google is faked. The dates themselves have their own suite
 * (lib/lessons/recurring-dates.test.ts).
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
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { generateRecurringLessons } from './recurring-actions';

const mockCreateEvent = jest.fn();
jest.mock('@/lib/google', () => ({
  createGoogleCalendarEvent: (...args: unknown[]) => mockCreateEvent(...args),
  updateGoogleCalendarEvent: jest.fn(),
  deleteGoogleCalendarEvent: jest.fn(),
}));

type Login = { email: string; password: string; id: string; userId: string };
type Input = Parameters<typeof generateRecurringLessons>[0];

const WEEK = 7 * 24 * 60 * 60 * 1000;
const STAFF_ONLY = 'Only admins and teachers can create lessons';

describeIfRls('generateRecurringLessons on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: Login;
  /** Only an admin: neither a teacher nor a student. */
  let admin: Login;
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
      .like('title', 'RLS seria%')
      .in('teacher_id', [fx.teacherA.id, fx.teacherB.id, demoTeacher.id, admin.id])
      .order('scheduled_at');
    expect(error).toBeNull();
    return data ?? [];
  };

  const lastNumber = async () => {
    const { data } = await fx.service
      .from('lessons')
      .select('lesson_teacher_number')
      .eq('student_id', fx.studentA1.id);
    return Math.max(0, ...(data ?? []).map((row) => row.lesson_teacher_number ?? 0));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoTeacher = await createRlsUser(fx.service, 'teacher', `demo-series-${Date.now()}`);
    admin = await createRlsUser(fx.service, 'admin', `series-${Date.now()}`, {
      is_development: false,
    });
    songs = [await fx.seedSong('series-1'), await fx.seedSong('series-2')];
  }, 60_000);

  afterEach(async () => {
    const ids = (await saved()).map((lesson) => lesson.id);
    await fx.service.from('lessons').delete().in('id', ids);
  });

  // What is left goes with the accounts.
  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [demoTeacher, admin]);
  });

  it('saves a lesson a week with everything the form sent, numbered after the earlier ones', async () => {
    const last = await lastNumber();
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

  it('writes the number of each lesson into a title with "#{n}"', async () => {
    await actAs(fx.teacherA);
    // The pair has several numbers already, so the count goes on from the highest.
    await generateRecurringLessons(series({ weeks: 3, startDate: '2031-09-02T15:00:00.000Z' }));
    const last = await lastNumber();
    expect(last).toBeGreaterThanOrEqual(4);
    await generateRecurringLessons(series({ weeks: 2, titleTemplate: 'RLS seria #{n}' }));
    expect((await saved()).slice(3)).toMatchObject([
      { title: `RLS seria ${last + 1}`, lesson_teacher_number: last + 1 },
      { title: `RLS seria ${last + 2}`, lesson_teacher_number: last + 2 },
    ]);
  });

  it("saves an admin's series as their own lessons, numbered apart from the teacher's", async () => {
    expect(await lastNumber()).toBeGreaterThan(0); // the student's lessons with teacher A
    await actAs(admin);
    await expect(
      generateRecurringLessons(series({ weeks: 2, titleTemplate: 'RLS seria #{n}' }))
    ).resolves.toEqual({ created: 2, lessons: expect.any(Array) });
    const pair = { teacher_id: admin.id, student_id: fx.studentA1.id };
    expect(await saved()).toMatchObject([
      { ...pair, title: 'RLS seria 1', lesson_teacher_number: 1 },
      { ...pair, title: 'RLS seria 2', lesson_teacher_number: 2 },
    ]);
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
    [
      'a series of no weeks',
      () => actAs(fx.teacherA),
      { weeks: 0 },
      expect.stringMatching(/^Validation error/),
    ],
    [
      'a series longer than a year',
      () => actAs(fx.teacherA),
      { weeks: 53 },
      expect.stringMatching(/^Validation error/),
    ],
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

  // Known fault: the action passes on the database's own words.
  it.failing('answers a failed save with a fixed text', async () => {
    await actAs(fx.teacherA);
    const result = await withFailingRequest({ method: 'POST', table: 'lessons' }, () =>
      generateRecurringLessons(series())
    );
    expect(result).toEqual({ error: expect.not.stringContaining('request failed by the test') });
  });

  describe('for a teacher with Google Calendar connected', () => {
    beforeAll(async () => {
      const { error } = await fx.service
        .from('user_integrations')
        .insert({ user_id: fx.teacherA.userId, provider: 'google', access_token: 'rls-fake' });
      if (error) throw new Error(`user_integrations insert failed: ${error.message}`);
    });
    afterAll(async () => {
      await fx.service.from('user_integrations').delete().eq('user_id', fx.teacherA.userId);
    });
    beforeEach(async () => {
      mockCreateEvent.mockReset();
      mockCreateEvent.mockImplementation(async () => ({ eventId: `rls-event-${randomUUID()}` }));
      await actAs(fx.teacherA);
    });

    const events = async () => (await saved()).map((row) => row.google_event_id);

    /** What Google was asked for, in the order of the lessons. */
    const sent = () =>
      mockCreateEvent.mock.calls
        .map(([userId, event]) => ({ userId, ...event }))
        .sort((a, b) => Date.parse(a.scheduled_at) - Date.parse(b.scheduled_at));

    it('gives every lesson its own event in that calendar: its time, title, length and student', async () => {
      const values = { titleTemplate: 'RLS seria #{n}', durationMinutes: 45 };
      await expect(generateRecurringLessons(series(values))).resolves.toEqual({
        created: 4,
        lessons: expect.any(Array),
      });
      const rows = await saved();
      expect(new Set(rows.map((row) => row.title)).size).toBe(4);
      expect(sent()).toEqual(
        rows.map(({ scheduled_at, title }) => ({
          userId: fx.teacherA.userId,
          scheduled_at,
          title,
          duration_minutes: 45,
          student_email: fx.studentA1.email,
        }))
      );
      const ids = await events();
      expect(ids).toEqual(Array(4).fill(expect.stringMatching(/^rls-event-/)));
      expect(new Set(ids).size).toBe(4);
    });

    // Known fault: the action does not read the notes back after saving, so the events of a
    // series go without them; the event of a single lesson carries them.
    it.failing('puts the notes of the series into every event', async () => {
      await generateRecurringLessons(series({ notes: 'Kapodaster' }));
      expect(sent().map((event) => event.notes)).toEqual(Array(4).fill('Kapodaster'));
    });

    it('keeps the series and warns when Google fails for one of the lessons', async () => {
      mockCreateEvent.mockRejectedValueOnce(new Error('Google API error'));
      await expect(generateRecurringLessons(series())).resolves.toMatchObject({
        created: 4,
        warnings: ['calendar_not_updated'],
      });
      const ids = await events();
      expect(ids).toHaveLength(4);
      expect(ids.filter((id) => id === null)).toHaveLength(1);
    });

    it('warns about both when the songs and Google fail, also for a series of one', async () => {
      mockCreateEvent.mockRejectedValueOnce(new Error('Google API error'));
      const one = series({ weeks: 1, songIds: [randomUUID()] });
      await expect(generateRecurringLessons(one)).resolves.toMatchObject({
        created: 1,
        warnings: ['songs_not_saved', 'calendar_not_updated'],
      });
      expect(await events()).toEqual([null]);
    });

    it('makes no event when the database refuses the series', async () => {
      await generateRecurringLessons(series({ durationMinutes: 10 }));
      expect(await saved()).toEqual([]);
      expect(mockCreateEvent).not.toHaveBeenCalled();
    });
  });
});
