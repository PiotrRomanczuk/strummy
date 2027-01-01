/**
 * The release year of a song: the database takes exactly the years the song form takes. Where the two differed, the
 * form let the year through and the save failed with no word about which field was wrong.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { SongFieldsSchema } from '@/schemas/SongFormSchema';

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from './index';

describeIfRls('songs.release_year — the form and the database agree', () => {
  let fx: TwoTeacherFixture;
  let song: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    song = await fx.seedSong('release-year');
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each([
    [-1, false],
    [0, false],
    [1499, false],
    [1500, true],
    [1720, true],
    [1896, true],
    [1899, true],
    [1900, true],
    [2100, true],
    [2101, false],
    [null, true],
  ])('%p: accepted = %p, by both', async (release_year, accepted) => {
    const { data, error } = await fx.teacherA.client
      .from('songs')
      .update({ release_year })
      .eq('id', song)
      .select('release_year');

    expect(error?.code).toBe(accepted ? undefined : '23514');
    if (accepted) expect(data).toEqual([{ release_year }]);
    expect(SongFieldsSchema.shape.release_year.safeParse(release_year).success).toBe(accepted);
  });
});
