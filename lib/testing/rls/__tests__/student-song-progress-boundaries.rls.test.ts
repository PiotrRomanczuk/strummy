/**
 * Boundaries of `student_song_progress` (#1136, #1204) beyond the base suite: admin, a parent of ANOTHER family,
 * anonymous callers, the column constraints and the `marked_by` rule. Who may write a progress mark is the
 * permission this table exists for: the teacher of the student and an admin, never the student or a parent.
 * Everything seeded is deleted in afterAll (songs cascade their marks; auth users cascade their profiles).
 */

import { createClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('student_song_progress RLS — admin, other families, anon, constraints', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let parentB: SeededUser;
  let songId: string;
  const token = `spb${Date.now()}`;

  const row = (marker: SeededUser, overrides: Record<string, unknown> = {}) => ({
    student_id: fx.studentA1.id,
    song_id: songId,
    part_label: 'A',
    tempo_percent: 70,
    marked_by: marker.id,
    ...overrides,
  });

  const visibleTo = async (user: Pick<SeededUser, 'client'>) =>
    (await user.client.from('student_song_progress').select('id').eq('song_id', songId)).data ?? [];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    songId = await fx.seedSong(`progress-boundaries-${token}`);
    admin = await createSignedInRlsUser(fx.service, 'admin', `${token}-admin`);
    parentB = await createSignedInRlsUser(fx.service, 'student', `${token}-parent`);
    const linked = await Promise.all([
      fx.service.from('profiles').update({ is_parent: true }).eq('id', parentB.id),
      fx.service.from('profiles').update({ parent_id: parentB.id }).eq('id', fx.studentB1.id),
    ]);
    const failed = linked.find((result) => result.error);
    if (failed?.error) throw new Error(`link parent failed: ${failed.error.message}`);
    // One mark of the teacher of A1, to be looked at by everybody below.
    const seeded = await fx.service
      .from('student_song_progress')
      .insert(row(fx.teacherA, { tempo_percent: 90 }));
    if (seeded.error) throw new Error(`seed mark failed: ${seeded.error.message}`);
  }, 60_000);

  afterAll(async () => {
    await fx?.service.from('profiles').update({ parent_id: null }).eq('id', fx.studentB1.id);
    await fx?.service.from('student_song_progress').delete().eq('song_id', songId);
    if (parentB) await fx.service.auth.admin.deleteUser(parentB.userId);
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('an admin reads every mark and marks any student under their own profile', async () => {
    expect((await visibleTo(admin)).length).toBeGreaterThanOrEqual(1);
    const created = await admin.client
      .from('student_song_progress')
      .insert(row(admin, { student_id: fx.studentB1.id, part_label: 'B' }))
      .select('id')
      .single();
    expect(created.error).toBeNull();
    const removed = await admin.client
      .from('student_song_progress')
      .delete()
      .eq('id', created.data?.id as string)
      .select('id');
    expect(removed.data).toEqual([{ id: created.data?.id }]);
  });

  it('an admin may delete a mark another teacher made', async () => {
    const made = await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { part_label: 'C' }))
      .select('id')
      .single();
    expect(made.error).toBeNull();
    const removed = await admin.client
      .from('student_song_progress')
      .delete()
      .eq('id', made.data?.id as string)
      .select('id');
    expect(removed.data).toEqual([{ id: made.data?.id }]);
  });

  it('a parent of another family reads nothing of this student and cannot mark', async () => {
    expect(await visibleTo(parentB)).toEqual([]);
    const inserted = await parentB.client.from('student_song_progress').insert(row(parentB));
    expect(inserted.error).not.toBeNull();
    const ownChild = await parentB.client
      .from('student_song_progress')
      .insert(row(parentB, { student_id: fx.studentB1.id }));
    expect(ownChild.error).not.toBeNull();
  });

  it('the student of another teacher sees nothing, and cannot delete the mark either', async () => {
    expect(await visibleTo(fx.studentB1)).toEqual([]);
    const deleted = await fx.studentB1.client
      .from('student_song_progress')
      .delete()
      .eq('song_id', songId)
      .select('id');
    expect(deleted.data ?? []).toEqual([]);
    expect(
      (await fx.service.from('student_song_progress').select('id').eq('song_id', songId)).data
        ?.length
    ).toBeGreaterThan(0);
  });

  it('the student cannot delete their own marks (only the marker or an admin can)', async () => {
    const deleted = await fx.studentA1.client
      .from('student_song_progress')
      .delete()
      .eq('song_id', songId)
      .select('id');
    expect(deleted.data ?? []).toEqual([]);
    expect((await visibleTo(fx.studentA1)).length).toBeGreaterThan(0);
  });

  it('an anonymous caller reads and writes nothing', async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    const anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const read = await anon.from('student_song_progress').select('id').eq('song_id', songId);
    expect(read.data ?? []).toEqual([]);
    const inserted = await anon.from('student_song_progress').insert({ ...row(fx.teacherA) });
    expect(inserted.error).not.toBeNull();
  });

  it('a mark without marked_by is stamped with the caller; an explicit null is refused', async () => {
    const { marked_by: _omitted, ...withoutMarker } = row(fx.teacherA, { part_label: 'D' });
    const stamped = await fx.teacherA.client
      .from('student_song_progress')
      .insert(withoutMarker)
      .select('marked_by')
      .single();
    expect(stamped.error).toBeNull();
    expect(stamped.data?.marked_by).toBe(fx.teacherA.id);

    const nullMarker = await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { part_label: 'E', marked_by: null }));
    expect(nullMarker.error).not.toBeNull();
  });

  it('refuses a tempo outside 1–200 and a part label outside 1–16 characters, at the database', async () => {
    for (const bad of [
      { tempo_percent: 0 },
      { tempo_percent: -10 },
      { tempo_percent: 201 },
      { part_label: '' },
      { part_label: 'x'.repeat(17) },
    ]) {
      const inserted = await fx.teacherA.client
        .from('student_song_progress')
        .insert(row(fx.teacherA, bad));
      expect(inserted.error).not.toBeNull();
    }
  });

  it('accepts the whole song (null label) and a 16-character label', async () => {
    const whole = await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { part_label: null, tempo_percent: 100 }));
    expect(whole.error).toBeNull();
    const long = await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { part_label: 'x'.repeat(16) }));
    expect(long.error).toBeNull();
  });

  it('keeps history: two marks of one part are two rows, the latest is read by time', async () => {
    await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { part_label: 'H', tempo_percent: 50 }));
    await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { part_label: 'H', tempo_percent: 75 }));
    const { data } = await fx.studentA1.client
      .from('student_song_progress')
      .select('tempo_percent')
      .eq('song_id', songId)
      .eq('part_label', 'H')
      .order('marked_at', { ascending: false });
    expect(data?.map((mark) => mark.tempo_percent)).toEqual([75, 50]);
  });

  it('deleting the song removes its marks', async () => {
    const extraSong = await fx.seedSong(`progress-cascade-${token}`);
    const made = await fx.teacherA.client
      .from('student_song_progress')
      .insert(row(fx.teacherA, { song_id: extraSong }));
    expect(made.error).toBeNull();
    await fx.service.from('songs').delete().eq('id', extraSong);
    const left = await fx.service
      .from('student_song_progress')
      .select('id')
      .eq('song_id', extraSong);
    expect(left.data ?? []).toEqual([]);
  });
});
