/**
 * `song_difficulty_metrics()` (OpenProject #2420, migration 20261205120000): a student reads the difficulty
 * numbers measured from a song's recording — and nothing else of the analysis — while `song_analyses` itself
 * stays staff-only. Anonymous callers get nothing.
 */

import { createClient } from '@supabase/supabase-js';

import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const METRICS = {
  bpm: 115.38,
  chords: 6,
  barre_share: 0.27,
  chord_changes_per_bar: 0.99,
  strum_off_beat: 0.52,
  strum_sixteenths: 0.16,
  tempo_wobble: 0.019,
};

describeIfRls('song_difficulty_metrics — numbers for students, analysis stays staff-only', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let deletedSongId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('difficulty-metrics');
    deletedSongId = await fx.seedSong('difficulty-metrics-deleted');
    for (const id of [songId, deletedSongId]) {
      const inserted = await fx.service.from('song_analyses').insert({
        song_id: id,
        tool: 'rls',
        source_url: 'https://www.youtube.com/watch?v=Y7C21yNsw2g',
        analysis: { key: { tonic: 'G', scale: 'major' }, metrics: METRICS },
      });
      if (inserted.error) throw new Error(`insert song_analyses failed: ${inserted.error.message}`);
    }
    const deleted = await fx.service
      .from('songs')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', deletedSongId);
    if (deleted.error) throw new Error(`soft-delete song failed: ${deleted.error.message}`);
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('gives a student the derived numbers of a song outside their repertoire', async () => {
    const { data, error } = await fx.studentB1.client
      .rpc('song_difficulty_metrics')
      .eq('song_id', songId)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toEqual({
      song_id: songId,
      barre_share: 0.27,
      chord_changes_per_bar: 0.99,
      strum_off_beat: 0.52,
      strum_sixteenths: 0.16,
      chord_count: 6,
    });
  });

  it('leaves out a deleted song', async () => {
    const { data, error } = await fx.studentB1.client
      .rpc('song_difficulty_metrics')
      .eq('song_id', deletedSongId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('still hides song_analyses from the student', async () => {
    const { data, error } = await fx.studentB1.client
      .from('song_analyses')
      .select('song_id, analysis')
      .eq('song_id', songId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('refuses an anonymous caller', async () => {
    const env = readRlsEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const { data, error } = await anon.rpc('song_difficulty_metrics');
    expect(data ?? []).toEqual([]);
    expect(error).not.toBeNull();
  });
});
