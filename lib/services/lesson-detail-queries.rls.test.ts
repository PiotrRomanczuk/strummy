/**
 * The lesson page's queries on the real database. First the songs, which keep
 * their order: Postgres returns unordered rows as they lie on disk, and an
 * UPDATE moves a row, so a mocked client cannot show this. Then which lessons,
 * homework and changes belong on the page.
 *
 * Who may open a lesson: app/dashboard/lessons/actions.content.rls.test.ts.
 * Missing values and failed queries: __tests__/lesson-detail-queries.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import { logger } from '@/lib/logger';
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

import {
  getLessonAssignments,
  getLessonContinuity,
  getLessonDetail,
  getLessonHistory,
  getLessonSongHistory,
} from './lesson-detail-queries';

describeIfRls('getLessonDetail — the order of the songs', () => {
  let fx: TwoTeacherFixture;
  let songIds: string[];

  const attach = async (ids: string[]) => {
    const { error } = await fx.teacherA.client
      .from('lesson_songs')
      .insert(ids.map((song_id) => ({ lesson_id: fx.lessonA.id, song_id })));
    expect(error).toBeNull();
  };
  const change = async (songId: string, values: Record<string, unknown>) => {
    const { error } = await fx.teacherA.client
      .from('lesson_songs')
      .update(values)
      .eq('song_id', songId);
    expect(error).toBeNull();
  };
  const onPage = async () =>
    (await getLessonDetail(fx.lessonA.id))?.songs.map((song) => song.songId);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songIds = [];
    for (let n = 1; n <= 8; n += 1) songIds.push(await fx.seedSong(`order ${n}`));
    await actAs(fx.teacherA);
  }, 60_000);

  // The lesson and its songs go with the fixture's accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  afterEach(async () => {
    await fx.service.from('lesson_songs').delete().eq('lesson_id', fx.lessonA.id);
  });

  it('is the order they were added in, whatever is saved on them', async () => {
    for (const id of songIds) await attach([id]);
    expect(await onPage()).toEqual(songIds);

    await change(songIds[0], { status: 'started' });
    await change(songIds[2], { notes: 'Refren' });
    await change(songIds[1], { status: 'mastered' });

    expect(await onPage()).toEqual(songIds);
  });

  // Songs added together carry the same time, so their own ids decide. Eight of them:
  // the order they were written in matches that by chance once in 40 320 runs.
  it('is one fixed order for songs added together', async () => {
    await attach(songIds);
    const { data } = await fx.service
      .from('lesson_songs')
      .select('song_id')
      .eq('lesson_id', fx.lessonA.id)
      .order('id');
    const fixed = data?.map((row) => row.song_id);
    expect(fixed).toHaveLength(songIds.length);

    expect(await onPage()).toEqual(fixed);
    await change(songIds[0], { status: 'started' });
    expect(await onPage()).toEqual(fixed);
  });
});

/**
 * Read by an admin, who may see every teacher's and student's rows: what is left
 * out here is left out by the query, not by the database's own rules.
 */
describeIfRls('what belongs on the page of a lesson', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let lessonId: string;
  const DELETED = { deleted_at: new Date().toISOString() };
  const on = (day: string) => `2031-${day}T16:00:00+00:00`;
  const NOW = on('05-20');

  const lesson = (day: string, over: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: day,
      scheduled_at: on(day),
      ...over,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `page-${Date.now().toString(36)}`);
    lessonId = await lesson('05-20');
    await actAs(admin);
  }, 60_000);

  // Lessons, homework and history go with the accounts.
  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  describe('getLessonDetail', () => {
    it('gives the whole lesson', async () => {
      await updateRow(fx.service, 'profiles', fx.teacherA.id, {
        full_name: 'Sarah Page',
        avatar_color: '#2f4858',
      });
      await updateRow(fx.service, 'profiles', fx.studentA1.id, {
        full_name: 'Emma Page',
        skill_level: 'beginner',
        avatar_color: '#c08a3e',
      });
      const songId = await fx.seedSong('page');
      await updateRow(fx.service, 'songs', songId, {
        author: 'Trad',
        key: 'Em',
        release_year: 1968,
      });
      const id = await lesson('01-10', {
        status: 'CANCELLED',
        absence_billable: true,
        title: 'Cała lekcja',
        notes: 'Chwyt F barre',
        summary: 'Dziś akord F',
        summary_generated_at: on('01-11'),
        summary_sent_at: on('01-11'),
        duration_minutes: 45,
        format: 'video',
      });
      const link = { lesson_id: id, song_id: songId, status: 'started', notes: 'Refren' };
      await seedRow(fx.service, 'lesson_songs', link);
      const { data: stored } = await fx.service
        .from('lessons')
        .select('lesson_teacher_number')
        .eq('id', id)
        .single();
      const { data: song } = await fx.service
        .from('songs')
        .select('title')
        .eq('id', songId)
        .single();

      expect(stored?.lesson_teacher_number).toBeGreaterThan(0);
      expect(await getLessonDetail(id)).toEqual({
        id,
        scheduledAt: on('01-10'),
        status: 'CANCELLED',
        isAbsenceBillable: true,
        title: 'Cała lekcja',
        notes: 'Chwyt F barre',
        summary: 'Dziś akord F',
        summarySentAt: on('01-11'),
        isSummaryDraft: false,
        lessonTeacherNumber: stored?.lesson_teacher_number,
        durationMinutes: 45,
        format: 'video',
        teacherId: fx.teacherA.id,
        teacherName: 'Sarah Page',
        teacherColor: '#2f4858',
        studentId: fx.studentA1.id,
        studentName: 'Emma Page',
        studentEmail: fx.studentA1.email,
        studentLevel: 'beginner',
        studentColor: '#c08a3e',
        songs: [
          {
            songId,
            title: song?.title,
            author: 'Trad',
            key: 'Em',
            status: 'started',
            notes: 'Refren',
            releaseYear: 1968,
          },
        ],
      });
    });

    it('gives no deleted lesson, and nothing for an address that is not an id', async () => {
      const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
      try {
        const gone = await lesson('01-11');
        expect((await getLessonDetail(gone))?.id).toBe(gone);
        await updateRow(fx.service, 'lessons', gone, DELETED);
        expect(await getLessonDetail(gone)).toBeNull();
        expect(await getLessonDetail('not-an-id')).toBeNull();
        expect(warn).not.toHaveBeenCalled();
      } finally {
        warn.mockRestore();
      }
    });
  });

  it('getLessonAssignments: homework of this lesson, due soonest first, without a date last', async () => {
    const homework = (title: string, over: Record<string, unknown>) =>
      seedRow(fx.service, 'assignments', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        lesson_id: lessonId,
        title,
        ...over,
      });
    const undated = await homework('undated', {});
    const later = await homework('later', { due_date: '2031-06-10', status: 'in_progress' });
    const sooner = await homework('sooner', { due_date: '2031-05-27', status: 'completed' });
    await homework('deleted', { due_date: '2031-05-28', ...DELETED });
    await homework('of another lesson', { due_date: '2031-05-28', lesson_id: fx.lessonA.id });

    expect(await getLessonAssignments(lessonId)).toEqual([
      { id: sooner, title: 'sooner', dueDate: '2031-05-27', status: 'completed' },
      { id: later, title: 'later', dueDate: '2031-06-10', status: 'in_progress' },
      { id: undated, title: 'undated', dueDate: null, status: 'not_started' },
    ]);
  });

  it("getLessonContinuity: the student's latest lessons before this one, three unless told otherwise", async () => {
    const mine = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
    // Not in the order of their dates.
    for (const day of ['04-08', '04-29', '04-01', '04-22']) await lesson(day, mine);
    const last = await lesson('04-15', { ...mine, notes: 'Zwrotka', status: 'COMPLETED' });
    const current = await lesson('05-06', mine);
    await lesson('05-13', mine);
    await lesson('05-01', { ...mine, ...DELETED });
    await lesson('05-02', { student_id: fx.studentA1.id });
    const read = async (limit?: number) =>
      getLessonContinuity(fx.studentB1.id, current, on('05-06'), limit);

    expect((await read()).map((row) => row.title)).toEqual(['04-29', '04-22', '04-15']);
    expect((await read(4)).map((row) => row.title)).toEqual(['04-29', '04-22', '04-15', '04-08']);
    const { data: stored } = await fx.service
      .from('lessons')
      .select('lesson_teacher_number')
      .eq('id', last)
      .single();
    expect((await read())[2]).toEqual({
      id: last,
      lessonTeacherNumber: stored?.lesson_teacher_number,
      scheduledAt: on('04-15'),
      title: '04-15',
      notes: 'Zwrotka',
      status: 'COMPLETED',
    });
    // A lesson moved since the page was opened is still not its own predecessor.
    const fromLater = await getLessonContinuity(fx.studentB1.id, current, on('05-07'));
    expect(fromLater.map((row) => row.title)).toEqual(['04-29', '04-22', '04-15']);
  });

  it('getLessonHistory: the ten latest changes of this lesson, newest first', async () => {
    const change = (lesson_id: string, day: number) =>
      seedRow(fx.service, 'lesson_history', {
        lesson_id,
        changed_by: fx.teacherA.id,
        change_type: 'status_changed',
        previous_data: { status: 'SCHEDULED' },
        new_data: { status: 'IN_PROGRESS', day },
        changed_at: on(`06-${String(day).padStart(2, '0')}`),
      });
    // Not in the order of their dates.
    for (const day of [7, 2, 11, 4, 9, 1, 6, 12, 3, 10, 5, 8]) await change(lessonId, day);
    await change(fx.lessonA.id, 20);

    expect(await getLessonHistory(lessonId)).toEqual(
      [12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((day) => ({
        id: expect.any(String),
        changeType: 'status_changed',
        label: 'Status changed to IN PROGRESS',
        changedAt: on(`06-${String(day).padStart(2, '0')}`),
        previousData: { status: 'SCHEDULED' },
        newData: { status: 'IN_PROGRESS', day },
      }))
    );
    expect((await getLessonHistory(fx.lessonA.id))[0].newData).toMatchObject({ day: 20 });
  });

  it("getLessonSongHistory: the student's last three lessons with each song before this one", async () => {
    const [riff, ballad, unasked, fresh] = [
      await fx.seedSong('history riff'),
      await fx.seedSong('history ballad'),
      await fx.seedSong('history unasked'),
      await fx.seedSong('history fresh'),
    ];
    const played = async (
      day: string,
      songs: Record<string, Record<string, unknown>>,
      over: Record<string, unknown> = {}
    ) => {
      const lesson_id = await lesson(day, over);
      for (const [song_id, values] of Object.entries(songs)) {
        await seedRow(fx.service, 'lesson_songs', { lesson_id, song_id, ...values });
      }
    };
    // Not in the order of their dates.
    await played('03-10', { [riff]: { status: 'remembered', notes: 'Tempo 80' } });
    await played('03-03', { [riff]: { status: 'started' }, [ballad]: { status: 'to_learn' } });
    await played('03-24', { [riff]: { status: 'mastered' }, [unasked]: {} });
    await played('03-17', { [riff]: { status: 'with_author' } });
    await played('03-25', { [riff]: {} }, DELETED);
    await played('05-27', { [riff]: {} });
    await played(
      '03-26',
      { [riff]: {} },
      { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id }
    );

    const asked = [riff, ballad, fresh];
    expect(await getLessonSongHistory(fx.studentA1.id, asked, NOW)).toEqual({
      [riff]: [
        { date: on('03-24'), status: 'mastered', notes: null },
        { date: on('03-17'), status: 'with_author', notes: null },
        { date: on('03-10'), status: 'remembered', notes: 'Tempo 80' },
      ],
      [ballad]: [{ date: on('03-03'), status: 'to_learn', notes: null }],
    });
    expect(await getLessonSongHistory(fx.studentA1.id, [], NOW)).toEqual({});
  });
});
