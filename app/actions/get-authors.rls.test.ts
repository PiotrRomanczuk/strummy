/**
 * The list of song authors, read from the real catalogue. Only an admin can
 * read deleted songs, so the caller is one: for them the action's own filter
 * is what keeps a deleted song's author out.
 *
 * @see app/actions/get-authors.ts
 */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { getDistinctAuthors } from './get-authors';

describeIfRls('getDistinctAuthors', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('names each author once, in order, without blank authors and deleted songs', async () => {
    const songs = [
      { author: 'RLS Queen' },
      { author: 'RLS Abba' },
      { author: 'RLS Queen' },
      { author: '' },
      { author: null },
      { author: 'RLS Deleted', deleted_at: new Date().toISOString() },
    ];
    const ids: string[] = [];
    for (const [i, values] of songs.entries()) {
      const id = await fx.seedSong(`author ${i}`);
      await updateRow(fx.service, 'songs', id, values);
      ids.push(id);
    }

    await actAs(fx.teacherA);
    await expect(withOnlyRows('songs', ids, getDistinctAuthors)).resolves.toEqual([
      'RLS Abba',
      'RLS Queen',
    ]);
  });
});
