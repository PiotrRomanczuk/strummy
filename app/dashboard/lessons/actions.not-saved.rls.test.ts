/**
 * Lesson page actions that change nothing say so (real server actions, real
 * sessions). An UPDATE that matches no row is not a database error, so a stage
 * or a note for a song taken off the lesson in the meantime used to be answered
 * as saved.
 *
 * @see app/dashboard/lessons/actions.ts
 */
import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { updateLessonSongNotes, updateLessonSongs, updateLessonSongStatus } from './actions';

describeIfRls('lesson page actions that did not save', () => {
  let fx: TwoTeacherFixture;
  let songId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    songId = await fx.seedSong('not-saved');
    await actAs(fx.teacherA);
  }, 60_000);

  // The lesson and the homework go with the fixture's accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  describe('for a song taken off the lesson since the page was opened', () => {
    beforeEach(async () => {
      await updateLessonSongs(fx.lessonA.id, [songId]);
      await updateLessonSongs(fx.lessonA.id, []);
    });

    // Nothing may bring the song back either.
    afterEach(async () => {
      const { count } = await fx.service
        .from('lesson_songs')
        .select('id', { count: 'exact', head: true })
        .eq('lesson_id', fx.lessonA.id);
      expect(count).toBe(0);
    });

    it('a stage is refused', async () => {
      await expect(updateLessonSongStatus(fx.lessonA.id, songId, 'mastered')).rejects.toThrow(
        'Song is not on this lesson'
      );
    });

    it('a note is refused', async () => {
      await expect(updateLessonSongNotes(fx.lessonA.id, songId, 'Refren')).resolves.toEqual({
        error: 'Song is not on this lesson',
      });
    });
  });
});
