/**
 * The exercise library's query on the dev stack, under real sessions (`actAs`): a page of rows, an empty filter, a
 * failed query (#2872) and who sees what. The catalog of songs is shared by every teacher, so their exercises are too
 * (`song_exercises_select_staff`); a student and an anonymous visitor get none.
 *
 * @see lib/services/song-exercises.ts
 */
import { actAs, actAsAnonymous, describeIfRls, seedTwoTeachers } from '@/lib/testing/rls';
import type { TwoTeacherFixture } from '@/lib/testing/rls';
import type { ExerciseListParams } from '@/schemas/ExerciseListParamsSchema';

import { listExerciseSongs, listSongExercises } from './song-exercises';

describeIfRls('listSongExercises on the real database', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let emptySongId: string;
  const name = `rls-ex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('exercise-list');
    emptySongId = await fx.seedSong('exercise-list-empty');
    const saved = await fx.teacherA.client.from('song_exercises').insert({
      song_id: songId,
      recording_url: 'https://www.youtube.com/watch?v=bO28lB1uwp4',
      part_n: 1,
      name,
      kind: 'riff',
    });
    if (saved.error) throw new Error(`seed failed: ${saved.error.message}`);
  }, 60_000);

  // songs → song_exercises cascades; the fixture deletes both songs.
  afterAll(async () => fx?.cleanup());

  it('gives a teacher the page of their song, with the total', async () => {
    await actAs(fx.teacherA);
    const page = await listSongExercises({ page: 1, song: songId });
    expect(page).toEqual({
      ok: true,
      exercises: [expect.objectContaining({ name, songId, kind: 'riff' })],
      total: 1,
    });
    await expect(listExerciseSongs()).resolves.toContainEqual({
      id: songId,
      title: expect.any(String),
    });
  });

  it('tells an empty result from a failed query', async () => {
    await actAs(fx.teacherA);
    await expect(listSongExercises({ page: 1, song: emptySongId })).resolves.toEqual({
      ok: true,
      exercises: [],
      total: 0,
    });
    // Postgres refuses a song id that is not a uuid (22P02): the query fails, the page must not say "no exercises".
    const broken = { page: 1, song: 'not-a-uuid' } as ExerciseListParams;
    await expect(listSongExercises(broken)).resolves.toEqual({ ok: false });
  });

  it('shares the library between teachers, as it shares the song catalog', async () => {
    await actAs(fx.teacherB);
    const page = await listSongExercises({ page: 1, song: songId });
    expect(page.ok && page.exercises.map((e) => e.name)).toEqual([name]);
  });

  it('gives a student no exercises and refuses an anonymous visitor', async () => {
    await actAs(fx.studentA1);
    await expect(listSongExercises({ page: 1, song: songId })).resolves.toEqual({
      ok: true,
      exercises: [],
      total: 0,
    });
    actAsAnonymous();
    await expect(listSongExercises({ page: 1, song: songId })).resolves.toEqual({ ok: false });
  });
});
