/**
 * How a stage set on a lesson reaches the student's repertoire (AGENTS.md §1,
 * "Song Progress"). There are two write paths and no third:
 *   - a lesson song: the trigger `fn_sync_lesson_song_to_repertoire` creates the
 *     repertoire row and only ever moves its stage forward;
 *   - the teacher's direct override, `updateRepertoireEntryAction`, which may also
 *     move it back.
 * `song_status_history` is written by the trigger `fn_record_progress_history`,
 * once per real change, whichever path made it.
 *
 * The lesson side runs through the actions behind the lesson page, signed in as
 * the teacher; every outcome is read back with the service client.
 *
 * Fixture: seedTwoTeachers; teacher B is linked to student A1 as well, so a
 * student with two teachers is covered. Each test gets its own song.
 */

import { updateRepertoireEntryAction } from '@/app/actions/repertoire';
import { updateLessonSongs, updateLessonSongStatus } from '@/app/dashboard/lessons/actions';
import { LessonSongStatusEnum, SongStatusEnum } from '@/schemas/LessonSchema';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const REPERTOIRE_STAGES = SongStatusEnum.options;
type RepertoireStage = (typeof REPERTOIRE_STAGES)[number];
type LessonStage = (typeof LessonSongStatusEnum.options)[number];

/** `slow_tempo` exists only on a lesson song; in the repertoire it is still 'started'. */
const inRepertoire = (stage: LessonStage): RepertoireStage =>
  stage === 'slow_tempo' ? 'started' : stage;
const furthest = (a: RepertoireStage, b: RepertoireStage): RepertoireStage =>
  REPERTOIRE_STAGES[Math.max(REPERTOIRE_STAGES.indexOf(a), REPERTOIRE_STAGES.indexOf(b))];

describeIfRls('a stage set on a lesson and the student’s repertoire', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let songNumber = 0;

  /** The one repertoire row of the song; a second one, of anybody, is a failure in itself. */
  const entry = async () => {
    const { data, error } = await fx.service
      .from('student_repertoire')
      .select('id, student_id, current_status, started_at, mastered_at')
      .eq('song_id', songId);
    if (error) throw new Error(`student_repertoire read failed: ${error.message}`);
    expect(data).toHaveLength(1);
    return data[0];
  };
  /** Stage changes as "from → to", oldest first. */
  const history = async () => {
    const { data, error } = await fx.service
      .from('song_status_history')
      .select('student_id, previous_status, new_status')
      .eq('song_id', songId)
      .order('changed_at');
    if (error) throw new Error(`song_status_history read failed: ${error.message}`);
    expect(data.every((row) => row.student_id === fx.studentA1.id)).toBe(true);
    return data.map((row) => `${row.previous_status} → ${row.new_status}`);
  };
  const setStage = (stage: LessonStage, lessonId = fx.lessonA.id) =>
    updateLessonSongStatus(lessonId, songId, stage);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
    });
  }, 60_000);

  // The lessons, repertoire and history go with the fixture's accounts and songs.
  afterAll(async () => {
    await fx?.cleanup();
  });

  beforeEach(async () => {
    songId = await fx.seedSong(`repertoire ${(songNumber += 1)}`);
    await actAs(fx.teacherA);
  });

  it('attaching a song creates one entry to learn, linked to the lesson song, with no history', async () => {
    await updateLessonSongs(fx.lessonA.id, [songId]);

    const created = await entry();
    expect(created).toMatchObject({
      student_id: fx.studentA1.id,
      current_status: 'to_learn',
      started_at: null,
      mastered_at: null,
    });
    const { data: link } = await fx.service
      .from('lesson_songs')
      .select('repertoire_id')
      .eq('song_id', songId)
      .single();
    expect(link?.repertoire_id).toBe(created.id);
    expect(await history()).toEqual([]);
  });

  // Every stage on a lesson against every stage already reached: 30 pairs.
  describe.each(REPERTOIRE_STAGES)('a student who has reached "%s"', (reached) => {
    it.each(LessonSongStatusEnum.options)('and gets "%s" on a lesson', async (stage) => {
      const expected = furthest(reached, inRepertoire(stage));
      await updateLessonSongs(fx.lessonA.id, [songId]);
      // The lesson song must change to `stage` for the trigger to run at all.
      const { error } = await fx.service
        .from('lesson_songs')
        .update({ status: stage === 'mastered' ? 'to_learn' : 'mastered' })
        .eq('song_id', songId);
      expect(error).toBeNull();
      await updateRow(fx.service, 'student_repertoire', (await entry()).id, {
        current_status: reached,
      });
      await fx.service.from('song_status_history').delete().eq('song_id', songId);

      await setStage(stage);

      expect((await entry()).current_status).toBe(expected);
      expect(await history()).toEqual(expected === reached ? [] : [`${reached} → ${expected}`]);
    });
  });

  it('dates the start and the mastery once, on the way up', async () => {
    await updateLessonSongs(fx.lessonA.id, [songId]);
    await setStage('started');
    const started = await entry();
    expect(started.started_at).toEqual(expect.any(String));
    expect(started.mastered_at).toBeNull();

    await setStage('mastered');
    const mastered = await entry();
    expect(mastered.started_at).toBe(started.started_at);
    expect(mastered.mastered_at).toEqual(expect.any(String));

    // Back and up again on the lesson: the first dates stay.
    await setStage('to_learn');
    await setStage('mastered');
    expect(await entry()).toMatchObject({
      current_status: 'mastered',
      started_at: started.started_at,
      mastered_at: mastered.mastered_at,
    });
    expect(await history()).toEqual(['to_learn → started', 'started → mastered']);
  });

  it('a mastered song brought to a new lesson, even by another teacher, stays mastered', async () => {
    await updateLessonSongs(fx.lessonA.id, [songId]);
    await setStage('mastered');
    const lessonOfB = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
      title: 'RLS repertoire lesson of teacher B',
      scheduled_at: '2030-05-01T10:00:00Z',
    });

    await actAs(fx.teacherB);
    await updateLessonSongs(lessonOfB, [songId]);

    expect((await entry()).current_status).toBe('mastered');
    // Both teachers' lessons point at the same entry.
    const { data: links } = await fx.service
      .from('lesson_songs')
      .select('status, repertoire_id')
      .eq('song_id', songId)
      .order('created_at');
    expect(links?.map((l) => l.status)).toEqual(['mastered', 'to_learn']);
    expect(new Set(links?.map((l) => l.repertoire_id)).size).toBe(1);
  });

  it('taking a song off the lesson leaves the repertoire and its history', async () => {
    await updateLessonSongs(fx.lessonA.id, [songId]);
    await setStage('remembered');

    await updateLessonSongs(fx.lessonA.id, []);

    const { count } = await fx.service
      .from('lesson_songs')
      .select('id', { count: 'exact', head: true })
      .eq('song_id', songId);
    expect(count).toBe(0);
    expect((await entry()).current_status).toBe('remembered');
    expect(await history()).toEqual(['to_learn → remembered']);
  });

  it('the teacher may move the entry back directly, and a lower lesson stage does not undo it', async () => {
    await updateLessonSongs(fx.lessonA.id, [songId]);
    await setStage('mastered');

    const corrected = await updateRepertoireEntryAction((await entry()).id, {
      current_status: 'started',
    });
    expect(corrected).toEqual({ success: true });
    expect((await entry()).current_status).toBe('started');

    await setStage('to_learn');
    expect((await entry()).current_status).toBe('started');

    // Saving the entry again with the stage it already has is not a change.
    await updateRepertoireEntryAction((await entry()).id, { current_status: 'started' });
    expect(await history()).toEqual(['to_learn → mastered', 'mastered → started']);
  });
});
