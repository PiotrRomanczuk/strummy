/**
 * The exercise library's query on the dev stack, under real sessions (`actAs`): a page of rows, an empty filter, a
 * failed query (#2872) and who sees what. The catalog of songs is shared by every teacher, so their exercises are too
 * (`song_exercises_select_staff`); a student and an anonymous visitor get none.
 *
 * @see lib/services/song-exercises.ts
 */
import {
  actAs,
  actAsAnonymous,
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
} from '@/lib/testing/rls';
import type { SeededUser, TwoTeacherFixture } from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import type { ExerciseListParams } from '@/schemas/ExerciseListParamsSchema';

import { listExerciseSongs, listExercisesOfSong, listSongExercises } from './song-exercises';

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

describeIfRls('the exercise library: filters, pages and order', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  /** `full`: 27 exercises. `other`: one. `deleted`: one, but the song is deleted. `none`: no exercises. */
  const song = { other: '', full: '', deleted: '', none: '' };
  const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString();

  const exercise = (songId: string, name: string, minute: number, kind = 'riff') => ({
    song_id: songId,
    recording_url: 'https://www.youtube.com/watch?v=bO28lB1uwp4',
    part_n: 1,
    name,
    kind,
    created_at: at(minute),
  });
  const names = async (params: Partial<ExerciseListParams> = {}) => {
    const page = await listSongExercises({ page: 1, song: song.full, ...params });
    if (!page.ok) throw new Error('the list failed');
    return { names: page.exercises.map((e) => e.name), total: page.total };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'exercise-library');
    for (const label of Object.keys(song) as (keyof typeof song)[]) {
      song[label] = await fx.seedSong(`library-${label}`);
    }
    await updateRow(fx.service, 'songs', song.full, { author: 'RLS author' });
    const { error } = await fx.service.from('song_exercises').insert([
      // 24 plain ones first, then three with a name to search for; the last is the newest.
      ...Array.from({ length: 24 }, (_, i) => exercise(song.full, `plain ${i}`, i)),
      exercise(song.full, 'Solo 50%_off', 24, 'chords'),
      exercise(song.full, 'Solo 50 and off', 25, 'strum'),
      exercise(song.full, 'Intro', 26, 'chords'),
      exercise(song.other, 'Solo 50%_off', 27, 'chords'),
      exercise(song.deleted, 'Solo 50%_off', 28, 'chords'),
    ]);
    if (error) throw new Error(`seed failed: ${error.message}`);
    await updateRow(fx.service, 'songs', song.deleted, { deleted_at: at(30) });
  }, 60_000);

  beforeEach(() => actAs(fx.teacherA));

  // songs → song_exercises cascades.
  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin]);
  });

  it('gives 25 to a page, newest first, and the rest on the next', async () => {
    const first = await names();
    expect(first.total).toBe(27);
    expect(first.names).toHaveLength(25);
    expect(first.names.slice(0, 4)).toEqual([
      'Intro',
      'Solo 50 and off',
      'Solo 50%_off',
      'plain 23',
    ]);
    expect(await names({ page: 2 })).toEqual({ names: ['plain 1', 'plain 0'], total: 27 });
  });

  it('filters by kind, and by kind and name together', async () => {
    expect(await names({ kind: 'chords' })).toEqual({
      names: ['Intro', 'Solo 50%_off'],
      total: 2,
    });
    expect(await names({ kind: 'strum', q: 'solo' })).toEqual({
      names: ['Solo 50 and off'],
      total: 1,
    });
  });

  it('finds a part of the name in any letter case, with % and _ as plain characters', async () => {
    expect((await names({ q: 'SOLO' })).names).toEqual(['Solo 50 and off', 'Solo 50%_off']);
    expect((await names({ q: '50%_off' })).names).toEqual(['Solo 50%_off']);
    expect((await names({ q: '_ff' })).names).toEqual([]);
  });

  // Known fault: a star is read as "anything".
  it.failing('finds a part of the name with * as a plain character', async () => {
    expect((await names({ q: '50*off' })).names).toEqual([]);
  });

  it('lists songs that have an exercise, by title, and not a deleted one, for an admin either', async () => {
    for (const reader of [fx.teacherA, admin]) {
      await actAs(reader);
      const listed = await withOnlyRows('songs', Object.values(song), listExerciseSongs);
      expect(listed).toEqual([
        { id: song.full, title: expect.stringContaining('library-full') },
        { id: song.other, title: expect.stringContaining('library-other') },
      ]);
    }
  });

  it('an exercise of a deleted song is in no list and in no total, for an admin either', async () => {
    await actAs(admin);
    expect((await names({ song: song.other })).total).toBe(1);
    expect(await names({ song: song.deleted })).toEqual({ names: [], total: 0 });
    expect(await listExercisesOfSong(song.deleted)).toEqual([]);
  });

  it("gives all exercises of one song, newest first, with the song's title and author", async () => {
    const all = await listExercisesOfSong(song.full);
    expect(all).toHaveLength(27);
    expect(all[0]).toMatchObject({
      name: 'Intro',
      kind: 'chords',
      songId: song.full,
      songTitle: expect.stringContaining('library-full'),
      songAuthor: 'RLS author',
    });
    expect(all.at(-1)?.name).toBe('plain 0');
  });
});
