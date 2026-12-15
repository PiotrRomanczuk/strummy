/**
 * The songs list with the difficulty filter (#1285, #1172), run as the app runs it: `getSongsForList` as a signed-in
 * teacher and student against the dev stack, with real `song_analyses` metrics behind the
 * `song_difficulty_metrics()` RPC. The list is narrowed to this suite's own songs by a unique title token.
 *
 * Proves: each filter keeps the songs whose recording passes it and drops unanalysed ones, a student gets the same
 * answer as a teacher without being able to read `song_analyses`, the filters intersect with the technique/level/
 * search filters, soft-deleted songs never show, and the level breakdown follows the filter.
 */

import { getSongsForList, type SongsListFilters } from '@/lib/services/songs-list-queries';

import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const STAMP = `difflist${Date.now()}`;
const URL = 'https://www.youtube.com/watch?v=Y7C21yNsw2g';

const metrics = (over: Record<string, number>) => ({
  bpm: 100,
  chords: 4,
  barre_share: 0,
  chord_changes_per_bar: 0.5,
  strum_off_beat: 0.4,
  strum_sixteenths: 0.1,
  ...over,
});

type Kind = 'easy' | 'barre' | 'busy' | 'bare' | 'deleted';

describeIfRls('songs list — difficulty filter as teacher and student', () => {
  let fx: TwoTeacherFixture;
  const ids = {} as Record<Kind, string>;

  const list = async (who: 'teacherA' | 'studentA1', over: Partial<SongsListFilters> = {}) => {
    await actAs(fx[who]);
    const user = { id: fx[who].id };
    const roles = {
      isAdmin: false,
      isTeacher: who === 'teacherA',
      isStudent: who === 'studentA1',
    };
    return getSongsForList(user, roles, {
      sort: 'title',
      page: 1,
      search: STAMP,
      ...over,
    });
  };
  const idsOf = (result: Awaited<ReturnType<typeof list>>) => result.songs.map((song) => song.id);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const seeded: Record<Kind, Record<string, number> | null> = {
      easy: metrics({}),
      barre: metrics({ barre_share: 0.9 }),
      busy: metrics({ chord_changes_per_bar: 1.4, strum_off_beat: 0.7, strum_sixteenths: 0.4 }),
      bare: null,
      deleted: metrics({}),
    };
    for (const kind of Object.keys(seeded) as Kind[]) {
      ids[kind] = await fx.seedSong(`${STAMP}-${kind}`);
      const level = kind === 'easy' ? 'beginner' : 'advanced';
      await fx.service.from('songs').update({ level }).eq('id', ids[kind]);
      const row = seeded[kind];
      if (!row) continue;
      const { error } = await fx.service.from('song_analyses').insert({
        song_id: ids[kind],
        tool: 'rls',
        source_url: URL,
        analysis: { metrics: row },
      });
      if (error) throw new Error(`insert song_analyses failed: ${error.message}`);
    }
    const gone = await fx.service
      .from('songs')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', ids.deleted);
    if (gone.error) throw new Error(`soft-delete failed: ${gone.error.message}`);
  }, 40_000);

  afterAll(async () => {
    // songs -> song_analyses cascade.
    await fx?.cleanup();
  });

  it.each(['teacherA', 'studentA1'] as const)(
    '%s: without a filter the list holds every live song of the suite, never the deleted one',
    async (who) => {
      const result = await list(who);
      expect(idsOf(result).sort()).toEqual([ids.easy, ids.barre, ids.busy, ids.bare].sort());
      expect(result.total).toBe(4);
    }
  );

  it.each(['teacherA', 'studentA1'] as const)(
    '%s: no_barre keeps the songs without barre chords, easy_changes and steady_strum the calm ones',
    async (who) => {
      expect(idsOf(await list(who, { difficulty: 'no_barre' })).sort()).toEqual(
        [ids.easy, ids.busy].sort()
      );
      expect(idsOf(await list(who, { difficulty: 'easy_changes' })).sort()).toEqual(
        [ids.easy, ids.barre].sort()
      );
      expect(idsOf(await list(who, { difficulty: 'steady_strum' })).sort()).toEqual(
        [ids.easy, ids.barre].sort()
      );
    }
  );

  it('a song without an analysis never passes a difficulty filter', async () => {
    for (const difficulty of ['no_barre', 'easy_changes', 'steady_strum'] as const) {
      expect(idsOf(await list('teacherA', { difficulty }))).not.toContain(ids.bare);
    }
  });

  it('the difficulty filter combines with level and search; the level breakdown follows it', async () => {
    const beginnersOnly = await list('studentA1', { difficulty: 'no_barre', level: 'beginner' });
    expect(idsOf(beginnersOnly)).toEqual([ids.easy]);
    expect(beginnersOnly.total).toBe(1);

    const filtered = await list('studentA1', { difficulty: 'no_barre' });
    expect(filtered.breakdown).toMatchObject({ beginner: 1, advanced: 1 });

    const none = await list('teacherA', { difficulty: 'no_barre', search: `${STAMP}-barre` });
    expect(idsOf(none)).toEqual([]);
    expect(none.total).toBe(0);
  });

  it('a student cannot read song_analyses behind the filter', async () => {
    const { data } = await fx.studentA1.client
      .from('song_analyses')
      .select('id')
      .eq('song_id', ids.easy);
    expect(data).toEqual([]);
  });
});
