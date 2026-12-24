/**
 * Songs, stages and song notes of a lesson: the real server actions behind the
 * lesson page, under real sessions. What each one stores, what it leaves alone
 * and whom it refuses; then the page's own query, read as the student.
 *
 * Teacher B is linked to the same student, so only the lesson's `teacher_id`
 * tells the two teachers apart. A refusal is always followed by reading the
 * rows back with the service client.
 *
 * @see app/dashboard/lessons/actions.ts, lib/services/lesson-detail-queries.ts
 */
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { getLessonDetail } from '@/lib/services/lesson-detail-queries';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { LessonSongStatusEnum } from '@/schemas/LessonSchema';

import { updateLessonSongNotes, updateLessonSongs, updateLessonSongStatus } from './actions';

type Login = Awaited<ReturnType<typeof createRlsUser>>;
type SongName = 'riff' | 'ballad' | 'etude';
type StoredSong = { id: string; song: SongName; status: string; notes: string | null };

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describeIfRls('lesson content actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  let demoTeacher: Login;
  let songs: Record<SongName, string>;
  let lessonId: string;

  const seedLesson = () =>
    seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS lekcja z utworami',
      scheduled_at: '2030-04-10T15:00:00.000Z',
    });
  const attach = (lesson: string, song: SongName, values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'lesson_songs', { lesson_id: lesson, song_id: songs[song], ...values });

  /** The songs stored on a lesson, by name. */
  const stored = async (lesson = lessonId): Promise<StoredSong[]> => {
    const { data, error } = await fx.service
      .from('lesson_songs')
      .select('id, song_id, status, notes')
      .eq('lesson_id', lesson);
    if (error) throw new Error(`lesson_songs read failed: ${error.message}`);
    const nameOf = (id: string) =>
      (Object.keys(songs) as SongName[]).find((name) => songs[name] === id) as SongName;
    return data
      .map(({ id, song_id, status, notes }) => ({ id, song: nameOf(song_id), status, notes }))
      .sort((a, b) => a.song.localeCompare(b.song));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
    });
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    admin = await createRlsUser(fx.service, 'admin', `content-${tag}`, { is_development: false });
    demoTeacher = await createRlsUser(fx.service, 'teacher', `content-demo-${tag}`);
    songs = {
      riff: await fx.seedSong('content riff'),
      ballad: await fx.seedSong('content ballad'),
      etude: await fx.seedSong('content etude'),
    };
  }, 60_000);

  // The lessons go with the teachers' accounts.
  afterAll(async () => {
    if (!fx) return;
    for (const user of [admin, demoTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx.cleanup();
  });

  beforeEach(async () => {
    lessonId = await seedLesson();
    await actAs(fx.teacherA);
  });

  describe('the songs on a lesson', () => {
    it('adds new ones to learn, removes the dropped ones and keeps the rest as they were', async () => {
      const kept = await attach(lessonId, 'riff', {
        status: 'remembered',
        notes: 'Bicie w refrenie',
      });
      await attach(lessonId, 'ballad');
      revalidatedPaths.length = 0;

      await updateLessonSongs(lessonId, [songs.riff, songs.etude]);

      expect(await stored()).toEqual([
        { id: expect.any(String), song: 'etude', status: 'to_learn', notes: null },
        { id: kept, song: 'riff', status: 'remembered', notes: 'Bicie w refrenie' },
      ]);
      expect(revalidatedPaths).toEqual([`/dashboard/lessons/${lessonId}`]);
    });

    it('changes nothing when the list is the same, in any order', async () => {
      await updateLessonSongs(lessonId, [songs.riff, songs.ballad]);
      const before = await stored();
      await updateLessonSongs(lessonId, [songs.ballad, songs.riff]);
      expect(await stored()).toEqual(before);
    });

    it('takes every song off with an empty list, and off this lesson only', async () => {
      const other = await seedLesson();
      await attach(lessonId, 'riff');
      await attach(other, 'riff');
      await updateLessonSongs(lessonId, []);
      expect(await stored()).toEqual([]);
      expect(await stored(other)).toHaveLength(1);
    });

    it.each([
      ['a song that does not exist', () => [UNKNOWN_ID], 'Failed to update lesson songs'],
      ['something that is not an id', () => ['riff'], 'Invalid lesson or song IDs'],
    ])('refuses %s with fixed text and keeps the lesson as it was', async (_what, extra, text) => {
      await attach(lessonId, 'riff', { status: 'started' });
      const before = await stored();
      await expect(updateLessonSongs(lessonId, [songs.riff, ...extra()])).rejects.toThrow(text);
      expect(await stored()).toEqual(before);
    });
  });

  describe('the stage of a song', () => {
    it.each(LessonSongStatusEnum.options)('stores "%s" for that song alone', async (stage) => {
      const other = await seedLesson();
      const initial = stage === 'started' ? 'to_learn' : 'started';
      await attach(lessonId, 'riff', { status: initial });
      await attach(lessonId, 'ballad', { status: initial });
      await attach(other, 'riff', { status: initial });

      await updateLessonSongStatus(lessonId, songs.riff, stage);

      expect((await stored()).map((s) => [s.song, s.status])).toEqual([
        ['ballad', initial],
        ['riff', stage],
      ]);
      expect((await stored(other)).map((s) => s.status)).toEqual([initial]);
    });

    it('refuses a stage that does not exist', async () => {
      await attach(lessonId, 'riff', { status: 'started' });
      await expect(
        updateLessonSongStatus(lessonId, songs.riff, 'opanowany' as never)
      ).rejects.toThrow('Invalid lesson song status input');
      expect((await stored())[0].status).toBe('started');
    });
  });

  describe('the note on a song', () => {
    it.each([
      [
        'Polish letters, line breaks and an emoji',
        'Zażółć gęślą jaźń\n– próg 5 🎸\n\nRefren: „wolniej”',
      ],
      ['characters that mean something in HTML', '<b>Em</b> & G < 5 "próg" \'2\''],
      ['the longest allowed text', 'ą'.repeat(2000)],
      ['nothing, to clear it', ''],
    ])('stores %s exactly as typed', async (_what, text) => {
      await attach(lessonId, 'riff', { notes: 'Poprzednia' });
      await attach(lessonId, 'ballad', { notes: 'Inna' });
      await expect(updateLessonSongNotes(lessonId, songs.riff, text)).resolves.toEqual({
        success: true,
      });
      expect((await stored()).map((s) => [s.song, s.notes])).toEqual([
        ['ballad', 'Inna'],
        ['riff', text],
      ]);
    });

    it('refuses a text one character too long and keeps the old note', async () => {
      await attach(lessonId, 'riff', { notes: 'Poprzednia' });
      await expect(updateLessonSongNotes(lessonId, songs.riff, 'a'.repeat(2001))).resolves.toEqual({
        error: 'Invalid input for song notes',
      });
      expect((await stored())[0].notes).toBe('Poprzednia');
    });
  });

  describe('who may change them', () => {
    /** Each action once, as text: what the caller is told. */
    const attempts: [string, () => Promise<unknown>][] = [
      ['the songs', () => updateLessonSongs(lessonId, [songs.etude])],
      ['a stage', () => updateLessonSongStatus(lessonId, songs.riff, 'mastered')],
      ['a note', () => updateLessonSongNotes(lessonId, songs.riff, 'cudza notatka')],
    ];
    const answerOf = (attempt: () => Promise<unknown>) =>
      attempt().then(
        (result) => (result as { error?: string } | undefined)?.error ?? 'done',
        (error: Error) => error.message
      );

    describe.each(attempts)('%s', (_what, attempt) => {
      it.each([
        ['another teacher of the student', () => actAs(fx.teacherB), 'Lesson not found'],
        ["the lesson's student", () => actAs(fx.studentA1), 'Lesson not found'],
        ['a signed-out visitor', async () => actAsAnonymous(), 'Lesson not found'],
        ['a demo teacher', () => actAs(demoTeacher), TEST_ACCOUNT_MUTATION_ERROR],
      ])('not %s', async (_who, signIn, answer) => {
        await attach(lessonId, 'riff', { status: 'started', notes: 'Notatka' });
        const before = await stored();
        await signIn();
        expect(await answerOf(attempt)).toBe(answer);
        expect(await stored()).toEqual(before);
      });

      it('an admin may', async () => {
        await attach(lessonId, 'riff', { status: 'started', notes: 'Notatka' });
        const before = await stored();
        await actAs(admin);
        expect(await answerOf(attempt)).toBe('done');
        expect(await stored()).not.toEqual(before);
      });

      it('not even the teacher, once the lesson is deleted', async () => {
        await attach(lessonId, 'riff', { status: 'started', notes: 'Notatka' });
        const before = await stored();
        await updateRow(fx.service, 'lessons', lessonId, { deleted_at: new Date().toISOString() });
        expect(await answerOf(attempt)).toBe('Lesson not found');
        expect(await stored()).toEqual(before);
      });
    });
  });

  describe('what the student reads', () => {
    beforeEach(async () => {
      await updateRow(fx.service, 'lessons', lessonId, { notes: 'Ćwicz <wolno> & równo' });
      await updateLessonSongs(lessonId, [songs.riff]);
      await updateLessonSongStatus(lessonId, songs.riff, 'with_author');
      await updateLessonSongNotes(lessonId, songs.riff, 'Zwrotka bez zmian');
    });

    it('the notes, the song with its stage and note, exactly as the teacher left them', async () => {
      await actAs(fx.studentA1);
      expect(await getLessonDetail(lessonId)).toMatchObject({
        notes: 'Ćwicz <wolno> & równo',
        studentId: fx.studentA1.id,
        songs: [{ songId: songs.riff, status: 'with_author', notes: 'Zwrotka bez zmian' }],
      });
    });

    it.each([
      ['another student', () => actAs(fx.studentB1)],
      ['another teacher of the student', () => actAs(fx.teacherB)],
      ['a signed-out visitor', async () => actAsAnonymous()],
    ])('nothing at all, for %s', async (_who, signIn) => {
      await signIn();
      expect(await getLessonDetail(lessonId)).toBeNull();
    });
  });
});
