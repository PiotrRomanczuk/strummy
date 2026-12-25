/**
 * A student's progress on a song, as the database records it (CONTEXT.md, "Song Progress"):
 *   - via a lesson: `lesson_songs.status` moves `student_repertoire.current_status` forward, never back
 *     (`fn_sync_lesson_song_to_repertoire`);
 *   - by the teacher's direct override, which may also go back (`updateRepertoireEntryAction`).
 * Every change of the repertoire stage leaves one row in `song_status_history`, written by the trigger
 * `fn_record_progress_history` and by nobody else.
 *
 * No test here inserts a history row: each row asserted below was written by the trigger.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { updateRepertoireEntryAction } from '@/app/actions/repertoire';
import { updateLessonSongStatus } from '@/app/actions/songs';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const STAGES = ['to_learn', 'started', 'remembered', 'with_author', 'mastered'] as const;
type Stage = (typeof STAGES)[number];

/** Every ordered pair of different stages: 20 of them. */
const PAIRS = STAGES.flatMap((from) =>
  STAGES.filter((to) => to !== from).map((to) => ({ from, to }))
);

type Entry = {
  id: string;
  song_id: string;
  current_status: Stage;
  started_at: string | null;
  mastered_at: string | null;
};

describeIfRls('song progress — stages and their history', () => {
  let fx: TwoTeacherFixture;

  /** The trigger's rows for one song, oldest first. */
  const history = async (songId: string) => {
    const { data, error } = await fx.service
      .from('song_status_history')
      .select('student_id, previous_status, new_status')
      .eq('song_id', songId)
      .order('changed_at');
    if (error) throw new Error(`read history failed: ${error.message}`);
    return data;
  };
  /** Makes a change and returns only the rows it added, whatever the song's history was before. */
  const historyAddedBy = async (songId: string, change: () => Promise<unknown>) => {
    const before = await history(songId);
    await change();
    return (await history(songId)).slice(before.length);
  };
  const step = (previous_status: Stage, new_status: Stage) => ({
    // The profile id, not the auth id: the two differ for every fixture account.
    student_id: fx.studentA1.id,
    previous_status,
    new_status,
  });

  const entryOf = async (songId: string): Promise<Entry> => {
    const { data, error } = await fx.service
      .from('student_repertoire')
      .select('id, song_id, current_status, started_at, mastered_at')
      .eq('song_id', songId)
      .eq('student_id', fx.studentA1.id)
      .single();
    if (error) throw new Error(`read repertoire failed: ${error.message}`);
    return data as Entry;
  };

  /** A song in lesson A at `status`; the insert trigger makes the student's repertoire entry. */
  const songInLesson = async (label: string, status: Stage = 'to_learn') => {
    const songId = await fx.seedSong(label);
    const values = { lesson_id: fx.lessonA.id, song_id: songId, status };
    return { songId, lessonSongId: await seedRow(fx.service, 'lesson_songs', values) };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    // Repertoire, lesson songs and history go with the songs and the accounts.
    await fx?.cleanup();
  });

  describe('through a lesson', () => {
    it('a teacher walks a song to the end: one row per step, both dates set once', async () => {
      const { songId, lessonSongId } = await songInLesson('history-walk');
      expect(await entryOf(songId)).toMatchObject({ current_status: 'to_learn', started_at: null });
      expect(await history(songId)).toEqual([]);

      await actAs(fx.teacherA);
      await updateLessonSongStatus(lessonSongId, 'started');
      const started = await entryOf(songId);
      expect(started.started_at).not.toBeNull();
      expect(started.mastered_at).toBeNull();

      for (const stage of STAGES.slice(2)) await updateLessonSongStatus(lessonSongId, stage);

      const mastered = await entryOf(songId);
      expect(mastered.current_status).toBe('mastered');
      expect(mastered.started_at).toBe(started.started_at);
      expect(mastered.mastered_at).not.toBeNull();
      expect(await history(songId)).toEqual([
        step('to_learn', 'started'),
        step('started', 'remembered'),
        step('remembered', 'with_author'),
        step('with_author', 'mastered'),
      ]);
    });

    it.each(PAIRS)(
      '$from to $to: the repertoire keeps the furthest stage, and only a move forward is history',
      async ({ from, to }) => {
        const { songId, lessonSongId } = await songInLesson(`history-${from}-${to}`, from);

        const added = await historyAddedBy(songId, () =>
          updateRow(fx.service, 'lesson_songs', lessonSongId, { status: to })
        );

        const isForward = STAGES.indexOf(to) > STAGES.indexOf(from);
        expect((await entryOf(songId)).current_status).toBe(isForward ? to : from);
        expect(added).toEqual(isForward ? [step(from, to)] : []);
      }
    );

    it('a second lesson with the song at an earlier stage does not set the student back', async () => {
      const { songId } = await songInLesson('history-second-lesson', 'remembered');
      const entry = await entryOf(songId);
      const secondLesson = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS second lesson',
        scheduled_at: new Date().toISOString(),
      });

      const added = await historyAddedBy(songId, () =>
        seedRow(fx.service, 'lesson_songs', { lesson_id: secondLesson, song_id: songId })
      );

      const { data } = await fx.service
        .from('lesson_songs')
        .select('status, repertoire_id')
        .eq('lesson_id', secondLesson);
      expect(data).toEqual([{ status: 'to_learn', repertoire_id: entry.id }]);
      expect((await entryOf(songId)).current_status).toBe('remembered');
      expect(added).toEqual([]);
    });

    it('"slow tempo", which only a lesson knows, counts as started in the repertoire', async () => {
      const { songId, lessonSongId } = await songInLesson('history-slow-tempo');

      await updateRow(fx.service, 'lesson_songs', lessonSongId, { status: 'slow_tempo' });

      expect((await entryOf(songId)).current_status).toBe('started');
      expect(await history(songId)).toEqual([step('to_learn', 'started')]);
    });
  });

  describe("by the teacher's own correction", () => {
    it('may go back, and the step back is history too', async () => {
      const { songId } = await songInLesson('history-override', 'mastered');
      const { id } = await entryOf(songId);
      await actAs(fx.teacherA);

      const added = await historyAddedBy(songId, async () => {
        const saved = await updateRepertoireEntryAction(id, { current_status: 'started' });
        expect(saved).toEqual({ success: true });
      });

      expect((await entryOf(songId)).current_status).toBe('started');
      expect(added).toEqual([step('mastered', 'started')]);
    });

    it('writes nothing when the stage stays the same or only a note changes', async () => {
      const { songId } = await songInLesson('history-unchanged', 'started');
      const { id } = await entryOf(songId);
      await actAs(fx.teacherA);

      for (const change of [{ current_status: 'started' }, { teacher_notes: 'Watch the bridge' }]) {
        const added = await historyAddedBy(songId, async () => {
          expect(await updateRepertoireEntryAction(id, change)).toEqual({ success: true });
        });
        expect(added).toEqual([]);
      }
    });
  });

  describe('refused changes leave no history', () => {
    it("another teacher's and the student's own attempt", async () => {
      const { songId, lessonSongId } = await songInLesson('history-refused', 'started');
      const { id } = await entryOf(songId);

      for (const user of [fx.teacherB, fx.studentA1]) {
        await actAs(user);
        const added = await historyAddedBy(songId, async () => {
          const mastered = { current_status: 'mastered' };
          expect(await updateRepertoireEntryAction(id, mastered)).toHaveProperty('error');
          await expect(updateLessonSongStatus(lessonSongId, 'mastered')).rejects.toThrow();
          // Past the actions, straight at the table.
          await user.client.from('student_repertoire').update(mastered).eq('id', id);
        });

        expect([user.email, added]).toEqual([user.email, []]);
        expect((await entryOf(songId)).current_status).toBe('started');
      }
    });
  });
});
