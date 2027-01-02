/**
 * Song actions that no screen calls yet: the list of categories, the check for
 * a song that is already in the library and the delete of several songs. They
 * are kept for the screens to come and run here on the real database.
 *
 * That "the same title" is read literally (`A_` is not `AB`) is proven in
 * lib/testing/rls/song-form-limits.rls.test.ts.
 *
 * @see app/actions/songs.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { bulkSoftDeleteSongs, checkSongDuplicate, getExistingCategories } from './songs';

describeIfRls('song actions without a screen', () => {
  const token = `idle${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let demoTeacher: Awaited<ReturnType<typeof createRlsUser>>;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  const isDeleted = async (id: string) => {
    const { data } = await fx.service.from('songs').select('deleted_at').eq('id', id).single();
    return data?.deleted_at != null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoTeacher = await createRlsUser(fx.service, 'teacher', token);
    admin = await createRlsUser(fx.service, 'admin', token, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [demoTeacher, admin], async () => {
      const { error } = await fx.service.from('songs').delete().like('title', `%${token}%`);
      if (error) throw new Error(`songs: ${error.message}`);
    });
  }, 60_000);

  it('categories: one name for every spelling, the most used first, none for a song without one', async () => {
    const spellings = [`${token} rock`, `${token.toUpperCase()} ROCK`, `  ${token} Rock `];
    for (const category of [`${token} blues`, ...spellings, '', null]) {
      await seedRow(fx.service, 'songs', { title: rlsSongTitle(token), category });
    }
    await actAs(fx.teacherA);

    const categories = await getExistingCategories();

    const name = token.charAt(0).toUpperCase() + token.slice(1);
    expect(categories.filter((category) => category.name.startsWith(name))).toEqual([
      { name: `${name} Rock`, count: 3 },
      { name: `${name} Blues`, count: 1 },
    ]);
    expect(categories.map((category) => category.name)).not.toContain('');
  });

  it('categories: a failed read gives an empty list', async () => {
    await actAs(fx.teacherA);
    expect(await withFailingRequest({ table: 'songs' }, getExistingCategories)).toEqual([]);
  });

  it('a song is in the library when title and artist match, whatever the spaces around them', async () => {
    const title = rlsSongTitle(`${token} known`);
    const id = await seedRow(fx.service, 'songs', { title, author: 'RLS' });
    // A song without an artist is nobody's duplicate.
    await seedRow(fx.service, 'songs', { title, author: '' });
    await actAs(fx.teacherA);
    const found = { exists: true, existingTitle: title, existingAuthor: 'RLS' };

    expect(await checkSongDuplicate({ title: `  ${title} `, author: ' RLS ' })).toEqual(found);
    // The song being edited is not its own duplicate; another one still is.
    const edited = { title, author: 'RLS', excludeId: id };
    expect(await checkSongDuplicate(edited)).toEqual({ exists: false });
    expect(await checkSongDuplicate({ ...edited, excludeId: crypto.randomUUID() })).toEqual(found);
    for (const other of [
      { title, author: 'Somebody else' },
      { title: '   ', author: 'RLS' },
      { title, author: '' },
    ]) {
      expect(await checkSongDuplicate(other)).toEqual({ exists: false });
    }
  });

  it('deletes each song it may, and names what happened to the others', async () => {
    const [first, second, held, failed, alsoFailed] = [
      await fx.seedSong(`${token} bulk 1`),
      await fx.seedSong(`${token} bulk 2`),
      await fx.seedSong(`${token} bulk held`),
      await fx.seedSong(`${token} bulk failed`),
      await fx.seedSong(`${token} bulk also failed`),
    ];
    await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonA.id, song_id: held });
    await actAs(fx.teacherA);
    revalidatedPaths.length = 0;

    expect(await bulkSoftDeleteSongs([first, held, second])).toEqual({
      success: false,
      deletedCount: 2,
      errors: ['Cannot delete song with active lesson assignments'],
    });
    expect(await Promise.all([first, second, held].map(isDeleted))).toEqual([true, true, false]);
    expect(revalidatedPaths).toEqual(['/dashboard/songs']);

    const failing = { method: 'POST', table: 'rpc/soft_delete_song_with_cascade' };
    expect(
      await withFailingRequest(failing, () => bulkSoftDeleteSongs([failed, alsoFailed]))
    ).toEqual({
      success: false,
      deletedCount: 0,
      errors: [`Failed to delete song ${failed}`, `Failed to delete song ${alsoFailed}`],
    });
    expect(await bulkSoftDeleteSongs([failed, alsoFailed])).toEqual({
      success: true,
      deletedCount: 2,
      errors: [],
    });
    expect(await bulkSoftDeleteSongs([])).toEqual({ success: true, deletedCount: 0, errors: [] });
  });

  it('an admin deletes a song that a teacher added', async () => {
    const song = await fx.seedSong(`${token} bulk admin`);
    await actAs(admin);
    expect(await bulkSoftDeleteSongs([song])).toEqual({
      success: true,
      deletedCount: 1,
      errors: [],
    });
    expect(await isDeleted(song)).toBe(true);
  });

  it('a student and a demo account delete nothing', async () => {
    const song = await fx.seedSong(`${token} bulk refused`);
    await actAs(fx.studentA1);
    expect(await bulkSoftDeleteSongs([song])).toEqual({
      success: false,
      deletedCount: 0,
      errors: ['Unauthorized'],
    });
    await actAs(demoTeacher);
    await expect(bulkSoftDeleteSongs([song])).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);
    expect(await isDeleted(song)).toBe(false);
  });
});
