/**
 * One lesson open on two pages: a second tab, the phone beside the laptop, an
 * edit form left open. Saving on the older page must not undo what the newer
 * one saved. It used to: the older page sent its whole list of songs, and a
 * song added since was removed with its stage and note.
 *
 * Real server actions with real sessions; the lesson is read back with the
 * service client.
 *
 * @see app/dashboard/lessons/actions.ts, app/actions/lesson-edit.ts
 */
import { updateLessonAction } from '@/app/actions/lesson-edit';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import {
  addLessonSong,
  updateLessonSongNotes,
  updateLessonSongs,
  updateLessonSongStatus,
} from './actions';

const SCHEDULED_AT = '2030-05-20T16:00:00.000Z';
const NO_SUCH_SONG = '00000000-0000-4000-8000-000000000000';

describeIfRls('the songs of a lesson that is open on two pages', () => {
  let fx: TwoTeacherFixture;
  let first: string;
  let second: string;
  let third: string;

  /** "name: stage, note" of the songs on the lesson, in the order they were added. */
  const stored = async () => {
    const { data, error } = await fx.service
      .from('lesson_songs')
      .select('song_id, status, notes')
      .eq('lesson_id', fx.lessonA.id)
      .order('created_at');
    if (error) throw new Error(`lesson_songs read failed: ${error.message}`);
    const name = (id: string) => (id === first ? 'first' : id === second ? 'second' : 'third');
    return data.map((row) => `${name(row.song_id)}: ${row.status}, ${row.notes}`);
  };
  /** The newer page: adds the second song and works on it. */
  const newerPageAddsSecond = async () => {
    await addLessonSong(fx.lessonA.id, second);
    await updateLessonSongStatus(fx.lessonA.id, second, 'remembered');
    await updateLessonSongNotes(fx.lessonA.id, second, 'Bicie w refrenie');
  };
  const SECOND = 'second: remembered, Bicie w refrenie';
  /** Saves the edit form that was opened with `openedSongIds`. */
  const saveForm = (openedSongIds: string[], songIds: string[]) =>
    updateLessonAction(fx.lessonA.id, { scheduledAt: SCHEDULED_AT, songIds, openedSongIds });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    [first, second, third] = [
      await fx.seedSong('two-pages-first'),
      await fx.seedSong('two-pages-second'),
      await fx.seedSong('two-pages-third'),
    ];
  }, 60_000);

  // The lesson and its songs go with the fixture's accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  // Both pages open with the first song only.
  beforeEach(async () => {
    await actAs(fx.teacherA);
    await updateLessonSongs(fx.lessonA.id, []);
    await addLessonSong(fx.lessonA.id, first);
    expect(await stored()).toEqual(['first: to_learn, null']);
  });

  it('"+ Add song" on the older page keeps the song the newer one added, its stage and note', async () => {
    await newerPageAddsSecond();
    await addLessonSong(fx.lessonA.id, third);
    expect(await stored()).toEqual(['first: to_learn, null', SECOND, 'third: to_learn, null']);
  });

  it('adding the very song the newer page added changes nothing about it', async () => {
    await newerPageAddsSecond();
    await addLessonSong(fx.lessonA.id, second);
    expect(await stored()).toEqual(['first: to_learn, null', SECOND]);
  });

  it('an edit form opened earlier keeps it when only the date is changed', async () => {
    await newerPageAddsSecond();
    expect(await saveForm([first], [first])).toEqual({ lessonId: fx.lessonA.id });
    expect(await stored()).toEqual(['first: to_learn, null', SECOND]);
  });

  it('an edit form adds and removes what was changed in it, and only that', async () => {
    await newerPageAddsSecond();
    await saveForm([first], [third]);
    expect(await stored()).toEqual([SECOND, 'third: to_learn, null']);
  });

  it('an edit form does not bring back a song the newer page took off', async () => {
    await newerPageAddsSecond();
    await updateLessonSongs(fx.lessonA.id, [first]);
    await saveForm([first, second], [first, second]);
    expect(await stored()).toEqual(['first: to_learn, null']);
  });

  describe('adding a song', () => {
    it.each([
      ['another teacher', () => actAs(fx.teacherB)],
      ["the lesson's student", () => actAs(fx.studentA1)],
      ['a signed-out visitor', async () => actAsAnonymous()],
    ])('is refused for %s', async (_who, signIn) => {
      await signIn();
      await expect(addLessonSong(fx.lessonA.id, second)).rejects.toThrow('Lesson not found');
      expect(await stored()).toEqual(['first: to_learn, null']);
    });

    it('is refused for a song that does not exist and for an id that is not one', async () => {
      await expect(addLessonSong(fx.lessonA.id, NO_SUCH_SONG)).rejects.toThrow(
        'Failed to update lesson songs'
      );
      await expect(addLessonSong(fx.lessonA.id, 'abc')).rejects.toThrow(
        'Invalid lesson or song IDs'
      );
      expect(await stored()).toEqual(['first: to_learn, null']);
    });
  });
});
