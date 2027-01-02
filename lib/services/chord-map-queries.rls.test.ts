/**
 * The reads behind the chord map on a real database, each through the session of
 * the person who opens it: which songs are in the catalogue, and which count as
 * songs a student has played. Failed reads and unreadable chord fields are in
 * chord-map-queries.unit.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { NO_RECORDING_CATEGORIES } from '@/schemas/SongLinkSchema';

import { getChordMapCatalogue, getKnownShapes, getNewShapes } from './chord-map-queries';

describeIfRls('chord map reads', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createSignedInRlsUser>>;
  const songs: string[] = [];

  /** A song added by teacher A. */
  const song = async (label: string, chords: string, values: Record<string, unknown> = {}) => {
    const title = rlsSongTitle(label);
    const row = { title, chords, created_by: fx.teacherA.id, is_draft: false, ...values };
    const id = await seedRow(fx.service, 'songs', row);
    songs.push(id);
    return { id, title };
  };
  const playInLesson = (song_id: string, lesson_id = fx.lessonA.id) =>
    seedRow(fx.service, 'lesson_songs', { lesson_id, song_id, status: 'to_learn' });
  const learn = (song_id: string, current_status: string, student_id = fx.studentA1.id) =>
    seedRow(fx.service, 'student_repertoire', { student_id, song_id, current_status });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `chords-${Date.now()}`);
  }, 60_000);

  // Lessons and repertoire go with the accounts.
  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [admin], async () => {
      const { error } = await fx.service.from('songs').delete().in('id', songs);
      if (error) throw new Error(`songs: ${error.message}`);
    });
  });

  // A teacher may read drafts and an admin deleted songs: there the rows alone do not keep them out.
  describe('getChordMapCatalogue', () => {
    let first: { id: string; title: string };
    let second: { id: string; title: string };

    beforeAll(async () => {
      second = await song('b second', 'C F', { author: null });
      first = await song('a first', 'Em7 G Dsus4 A7sus4', { author: 'Author', category: 'Pop' });
      await song('c draft', 'C', { is_draft: true });
      await song('d deleted', 'C', { deleted_at: new Date().toISOString() });
      for (const category of Object.values(NO_RECORDING_CATEGORIES)) {
        await song(`e ${category}`, 'C', { category });
      }
      await song('f tab', 'e|--0--|');
    });

    it.each(['student', 'teacher', 'admin'])(
      'shows a %s the published songs by title, without drafts, deleted ones and exercises',
      async (role) => {
        await actAs({ student: fx.studentA1, teacher: fx.teacherA, admin }[role]!);

        expect(await withOnlyRows('songs', songs, getChordMapCatalogue)).toEqual([
          { ...first, author: 'Author', shapes: ['Em', 'G', 'D', 'A'] },
          { ...second, author: null, shapes: ['C', 'F'] },
        ]);
      }
    );
  });

  describe('the songs a student has played', () => {
    let current: string;

    beforeAll(async () => {
      const inLesson = await song('in a lesson', 'C F');
      const inBoth = await song('in both', 'Am G');
      const inRepertoire = await song('in the repertoire', 'D Bm');
      const planned = await song('only planned', 'Ebm');
      const ofDeletedLesson = await song('of a deleted lesson', 'Abm');
      const ofSomebodyElse = await song('of another student', 'F#');
      current = (await song('current', 'Am E')).id;

      await learn(inRepertoire.id, 'started');
      await learn(planned.id, 'to_learn');
      await learn(inBoth.id, 'mastered');
      for (const id of [inLesson.id, inBoth.id, current]) await playInLesson(id);

      const deletedLesson = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS deleted lesson',
        scheduled_at: new Date().toISOString(),
      });
      await playInLesson(ofDeletedLesson.id, deletedLesson);
      await updateRow(fx.service, 'lessons', deletedLesson, {
        deleted_at: new Date().toISOString(),
      });
      await playInLesson(ofSomebodyElse.id, fx.lessonB.id);
      await learn((await song('of another repertoire', 'Bb')).id, 'mastered', fx.studentB1.id);
    });

    it.each(['studentA1', 'teacherA'] as const)(
      'from lessons and repertoire past "to learn", each song once, read by %s',
      async (reader) => {
        await actAs(fx[reader]);

        const known = await getKnownShapes(fx.studentA1.id);

        expect(known.songCount).toBe(4);
        expect(known.shapes.sort()).toEqual(['Am', 'Bm', 'C', 'D', 'E', 'F', 'G']);
      }
    );

    it('without the one song that is left out', async () => {
      await actAs(fx.studentA1);

      const known = await getKnownShapes(fx.studentA1.id, current);

      expect(known.songCount).toBe(3);
      expect(known.shapes.sort()).toEqual(['Am', 'Bm', 'C', 'D', 'F', 'G']);
    });

    it('tells another teacher nothing about this student', async () => {
      await actAs(fx.teacherB);

      expect(await getKnownShapes(fx.studentA1.id)).toEqual({ shapes: [], songCount: 0 });
      // Their own student they can read.
      expect((await getKnownShapes(fx.studentB1.id)).shapes.sort()).toEqual(['Bb', 'F#']);
    });

    it('a shape is new when no other song has it: the song itself does not count', async () => {
      await actAs(fx.studentA1);

      expect(await getNewShapes({ id: current, chords: 'Am E B' }, fx.studentA1.id)).toEqual([
        'E',
        'B',
      ]);
    });

    it('every shape is new for a student without songs', async () => {
      await actAs(fx.teacherA);

      expect(await getNewShapes({ id: current, chords: 'Am E B' }, fx.teacherA.id)).toEqual([
        'Am',
        'E',
        'B',
      ]);
    });
  });
});
