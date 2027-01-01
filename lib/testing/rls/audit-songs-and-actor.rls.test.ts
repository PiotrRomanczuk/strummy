/**
 * audit_log on the real database:
 *   - songs leave a row for every add, change and removal (#4326);
 *   - a service-role write names the person in the x-strummy-actor header, and
 *     nobody else can use that header to act under another name (#4315).
 *
 * REQUIRES migrations 20261230220000 and 20261230220100.
 */
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AUDIT_ACTOR_HEADER, createAdminClient } from '@/lib/supabase/admin';
import { describeIfRls, readRlsEnv, seedTwoTeachers, type TwoTeacherFixture } from './index';

type AuditRow = {
  action: string;
  actor_id: string | null;
  changes: Record<string, unknown> & { old?: object; new?: object };
};

describeIfRls('audit_log: songs and the person behind a service-role write', () => {
  let fx: TwoTeacherFixture;

  /** Rows about one record, oldest first. */
  async function rowsOf(entityId: string, reader: SupabaseClient = fx.service) {
    const { data, error } = await reader
      .from('audit_log')
      .select('action, actor_id, changes')
      .eq('entity_id', entityId)
      .order('created_at');
    expect(error).toBeNull();
    return (data ?? []) as AuditRow[];
  }

  /** The app's own service-role client, pointed at the test database. */
  const adminFor = (actorProfileId?: string) => createAdminClient({ actorProfileId });

  const rename = async (client: SupabaseClient, songId: string, notes: string) => {
    const { error } = await client.from('songs').update({ notes }).eq('id', songId);
    expect(error).toBeNull();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('records a song added, changed and removed, with only what changed', async () => {
    const songId = await fx.seedSong('audit');
    await rename(fx.teacherA.client, songId, 'capo 2');
    await rename(fx.teacherA.client, songId, 'capo 2');
    const { error } = await fx.service
      .from('songs')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', songId);
    expect(error).toBeNull();

    const [added, changed, removed, ...rest] = await rowsOf(songId);
    // The second, identical save moved nothing but updated_at.
    expect(rest).toEqual([]);
    expect(added).toMatchObject({ action: 'created', actor_id: null });
    expect(added.changes).toMatchObject({ id: songId, title: expect.any(String) });
    expect(added.changes).not.toHaveProperty('search_vector');
    expect(changed).toEqual({
      action: 'updated',
      actor_id: fx.teacherA.id,
      changes: { old: {}, new: { notes: 'capo 2' } },
    });
    expect(removed).toMatchObject({ action: 'deleted', changes: { title: added.changes.title } });
  });

  it('is read by the person who acted, not by another teacher, a student or a visitor', async () => {
    const songId = await fx.seedSong('audit-read');
    await rename(fx.teacherA.client, songId, 'mine');
    const env = readRlsEnv()!;
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });

    expect(await rowsOf(songId, fx.teacherA.client)).toHaveLength(1);
    expect(await rowsOf(songId, fx.teacherB.client)).toEqual([]);
    expect(await rowsOf(songId, fx.studentA1.client)).toEqual([]);
    const visitor = await anon.from('audit_log').select('id').eq('entity_id', songId);
    expect(visitor.data ?? []).toEqual([]);
  });

  it('names the person a service-role write is made for', async () => {
    const songId = await fx.seedSong('actor');
    await rename(adminFor(fx.teacherB.id), songId, 'by B');
    await rename(adminFor(), songId, 'by a job');
    await rename(adminFor(randomUUID()), songId, 'by an id that is no profile');
    await rename(adminFor('not-an-id'), songId, 'by nonsense');

    const [, ...changes] = await rowsOf(songId);
    expect(changes.map((row) => row.actor_id)).toEqual([fx.teacherB.id, null, null, null]);
  });

  it('covers the older audited tables too', async () => {
    const { error } = await adminFor(fx.teacherB.id)
      .from('profiles')
      .update({ phone: '000' })
      .eq('id', fx.studentA1.id);
    expect(error).toBeNull();
    expect((await rowsOf(fx.studentA1.id)).at(-1)?.actor_id).toBe(fx.teacherB.id);
  });

  it('ignores the header from anyone but the service role', async () => {
    const songId = await fx.seedSong('spoof');
    const env = readRlsEnv()!;
    const session = (await fx.teacherA.client.auth.getSession()).data.session!;
    const spoofing = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          [AUDIT_ACTOR_HEADER]: fx.teacherB.id,
        },
      },
    });
    await rename(spoofing, songId, 'as somebody else');
    expect((await rowsOf(songId)).at(-1)).toMatchObject({
      action: 'updated',
      actor_id: fx.teacherA.id,
    });
  });

  it('does not let a browser ask who the actor is', async () => {
    const { error } = await fx.teacherA.client.rpc('audit_actor_id');
    expect(error?.code).toBe('42501');
  });
});
