/**
 * The lesson page's query on the real database: the songs keep their order.
 * Postgres returns unordered rows as they lie on disk, and an UPDATE moves a
 * row, so a mocked client cannot show this.
 */
import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { getLessonDetail } from './lesson-detail-queries';

describeIfRls('getLessonDetail — the order of the songs', () => {
  let fx: TwoTeacherFixture;
  let songIds: string[];

  const attach = async (ids: string[]) => {
    const { error } = await fx.teacherA.client
      .from('lesson_songs')
      .insert(ids.map((song_id) => ({ lesson_id: fx.lessonA.id, song_id })));
    expect(error).toBeNull();
  };
  const change = async (songId: string, values: Record<string, unknown>) => {
    const { error } = await fx.teacherA.client
      .from('lesson_songs')
      .update(values)
      .eq('song_id', songId);
    expect(error).toBeNull();
  };
  const onPage = async () =>
    (await getLessonDetail(fx.lessonA.id))?.songs.map((song) => song.songId);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songIds = [];
    for (let n = 1; n <= 8; n += 1) songIds.push(await fx.seedSong(`order ${n}`));
    await actAs(fx.teacherA);
  }, 60_000);

  // The lesson and its songs go with the fixture's accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  afterEach(async () => {
    await fx.service.from('lesson_songs').delete().eq('lesson_id', fx.lessonA.id);
  });

  it('is the order they were added in, whatever is saved on them', async () => {
    for (const id of songIds) await attach([id]);
    expect(await onPage()).toEqual(songIds);

    await change(songIds[0], { status: 'started' });
    await change(songIds[2], { notes: 'Refren' });
    await change(songIds[1], { status: 'mastered' });

    expect(await onPage()).toEqual(songIds);
  });

  // Songs added together carry the same time, so their own ids decide. Eight of them:
  // the order they were written in matches that by chance once in 40 320 runs.
  it('is one fixed order for songs added together', async () => {
    await attach(songIds);
    const { data } = await fx.service
      .from('lesson_songs')
      .select('song_id')
      .eq('lesson_id', fx.lessonA.id)
      .order('id');
    const fixed = data?.map((row) => row.song_id);
    expect(fixed).toHaveLength(songIds.length);

    expect(await onPage()).toEqual(fixed);
    await change(songIds[0], { status: 'started' });
    expect(await onPage()).toEqual(fixed);
  });
});
