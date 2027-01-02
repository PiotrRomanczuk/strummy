/**
 * The exercise loader on the real database: a second run changes nothing, and what a teacher did to an
 * exercise in the app survives the next run.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import type { RepoExercise } from '@/lib/exercises';
import { createServiceClient, describeIfRls, rlsRunId, rlsSongTitle } from '@/lib/testing/rls';

import { loadExercises } from './2027-01-repo-exercises';

const run = rlsRunId()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-');

const exercise = (name: string, more: Partial<RepoExercise> = {}): RepoExercise => ({
  key: `rls-${run}-loader-${name}`,
  title: rlsSongTitle(`loader ${name}`),
  topic: 'technique',
  level: 'beginner',
  tempo: 60,
  tab: 'e|-0-1-|\nB|-----|',
  notes: 'Graj równo.',
  ...more,
});

describeIfRls('loading the exercises of the repo', () => {
  const first = exercise('first', { tempo: null, chords: 'Em, Am' });
  const second = exercise('second');
  const repo = [first, second];
  const keys = repo.map(({ key }) => key);
  let db: SupabaseClient;

  const kinds = async (options: { commit?: boolean; overwrite?: boolean }) =>
    (await loadExercises(db, repo, { commit: false, overwrite: false, ...options })).map(
      ({ kind }) => kind
    );
  const rows = async () => {
    const { data, error } = await db
      .from('songs')
      .select('*')
      .in('exercise_key', keys)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data;
  };
  const edit = async (key: string, patch: Record<string, unknown>) => {
    const { error } = await db.from('songs').update(patch).eq('exercise_key', key);
    if (error) throw new Error(error.message);
  };

  beforeAll(() => {
    db = createServiceClient();
  });

  afterAll(async () => {
    const { error } = await db.from('songs').delete().in('exercise_key', keys);
    if (error) throw new Error(error.message);
  });

  it('writes nothing without --commit', async () => {
    expect(await kinds({})).toEqual(['insert', 'insert']);
    expect(await rows()).toEqual([]);
  });

  it('adds published exercises, the first one on top of a library that lists the newest first', async () => {
    expect(await kinds({ commit: true })).toEqual(['insert', 'insert']);
    const saved = await rows();
    expect(saved.map((row) => row.exercise_key)).toEqual(keys);
    expect(saved[0]).toMatchObject({
      title: first.title,
      author: 'Strummy',
      category: 'Ćwiczenia',
      level: 'beginner',
      tempo: null,
      exercise_topic: 'technique',
      notes: 'Graj równo.',
      chords: 'Em, Am',
      tab_notation: first.tab,
      is_draft: false,
      deleted_at: null,
    });
  });

  it('changes nothing in a second run', async () => {
    const before = await rows();
    expect(await kinds({ commit: true, overwrite: true })).toEqual(['unchanged', 'unchanged']);
    expect(await rows()).toEqual(before);
  });

  it("keeps a teacher's edit, and makes no second copy of a renamed exercise", async () => {
    const renamed = rlsSongTitle('loader renamed');
    await edit(first.key, { title: renamed });
    expect(await kinds({ commit: true })).toEqual(['differs', 'unchanged']);
    expect((await rows()).map(({ title }) => title)).toEqual([renamed, second.title]);
  });

  it('takes the text back to the one in the repo with --overwrite, and nothing else', async () => {
    await edit(first.key, { is_draft: true, capo_fret: 2 });
    expect(await kinds({ commit: true, overwrite: true })).toEqual(['differs', 'unchanged']);
    const [saved] = await rows();
    expect(saved).toMatchObject({ title: first.title, is_draft: true, capo_fret: 2 });
  });

  it('leaves a deleted exercise deleted', async () => {
    await edit(second.key, { deleted_at: new Date().toISOString(), tempo: 99 });
    expect(await kinds({ commit: true, overwrite: true })).toEqual(['unchanged', 'deleted']);
    const saved = await rows();
    expect(saved).toHaveLength(2);
    expect(saved[1]).toMatchObject({ tempo: 99, deleted_at: expect.any(String) });
  });
});
