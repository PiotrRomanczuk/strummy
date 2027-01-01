/**
 * RLS acceptance tests for `song_sections` (OpenProject 57, migration 20261203190000). Sections follow `songs`:
 * every signed-in user reads them, the teacher who added the song and admins write them. Before the migration a teacher's write failed
 * with 42501 because the policies checked the retired user_roles table.
 */

import { createClient } from '@supabase/supabase-js';
import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('song_sections RLS — everyone reads, the author writes', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let sectionId: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong('sections');
    const { data, error } = await fx.service
      .from('song_sections')
      .insert({ song_id: songId, section_type: 'verse', order_position: 1, chords: ['G'] })
      .select('id')
      .single();
    if (error || !data) throw new Error(`insert song_sections failed: ${error?.message}`);
    sectionId = data.id;
  }, 30_000);

  afterAll(async () => {
    // songs → song_sections cascades; fixture cleanup deletes the song.
    await fx?.cleanup();
  });

  it.each(['teacherA', 'teacherB', 'studentA1'] as const)('%s reads the section', async (who) => {
    const { data, error } = await fx[who].client
      .from('song_sections')
      .select('id, chords')
      .eq('id', sectionId)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data).toEqual({ id: sectionId, chords: ['G'] });
  });

  it('the author inserts, updates and deletes a section; another teacher does none of it', async () => {
    const { data: added, error: insertError } = await fx.teacherA.client
      .from('song_sections')
      .insert({ song_id: songId, section_type: 'chorus', order_position: 2 })
      .select('id')
      .single();
    expect(insertError).toBeNull();

    const other = fx.teacherB.client.from('song_sections');
    const foreign = { song_id: songId, section_type: 'bridge', order_position: 3 };
    expect((await other.insert(foreign)).error?.code).toBe('42501');
    expect((await other.update({ chords: [] }).eq('id', added!.id).select('id')).data).toEqual([]);
    expect((await other.delete().eq('id', added!.id).select('id')).data).toEqual([]);

    const { error: updateError } = await fx.teacherA.client
      .from('song_sections')
      .update({ chords: ['C', 'G'] })
      .eq('id', added!.id);
    expect(updateError).toBeNull();
    const { data: updated } = await fx.service
      .from('song_sections')
      .select('chords')
      .eq('id', added!.id)
      .single();
    expect(updated?.chords).toEqual(['C', 'G']);

    const { data: deleted, error: deleteError } = await fx.teacherA.client
      .from('song_sections')
      .delete()
      .eq('id', added!.id)
      .select('id');
    expect(deleteError).toBeNull();
    expect(deleted).toHaveLength(1);
  });

  it('a student cannot insert', async () => {
    const { error } = await fx.studentA1.client
      .from('song_sections')
      .insert({ song_id: songId, section_type: 'solo', order_position: 3 });
    expect(error).not.toBeNull();
  });

  it('a student cannot update or delete', async () => {
    await fx.studentA1.client.from('song_sections').update({ chords: [] }).eq('id', sectionId);
    const { data: deleted } = await fx.studentA1.client
      .from('song_sections')
      .delete()
      .eq('id', sectionId)
      .select('id');
    expect(deleted ?? []).toHaveLength(0);
    const { data } = await fx.service
      .from('song_sections')
      .select('chords')
      .eq('id', sectionId)
      .single();
    expect(data?.chords).toEqual(['G']);
  });

  it('anon reads nothing', async () => {
    const env = readRlsEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const { data } = await anon.from('song_sections').select('id').eq('id', sectionId);
    expect(data ?? []).toHaveLength(0);
  });
});
