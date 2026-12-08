/**
 * RLS for the log tables written by the server: auth_events (sign-in and
 * invite audit), user_history (student status changes written by the cron
 * through the admin client) and apple_shortcut_song_import_log (song imports
 * from the Apple Shortcut, one row per request of a signed-in user).
 *
 *   - auth_events, user_history: only an admin reads them; nobody writes
 *     them through a session (the server writes with the service role);
 *   - apple_shortcut_song_import_log: a user reads and inserts only rows of
 *     their own account; nobody else, admin included, sees them;
 *   - anonymous sees nothing anywhere.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  createServiceClient,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

const TAG = `rls-logs-${rlsRunId()}-${Date.now().toString(36)}`;

function anonClient(): SupabaseClient {
  const env = readRlsEnv()!;
  return createClient(env.supabaseUrl, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function ids(client: SupabaseClient, table: string, wanted: string[]): Promise<string[]> {
  const { data, error } = await client.from(table).select('id').in('id', wanted);
  expect(error).toBeNull();
  return ((data ?? []) as Array<{ id: string }>).map((r) => r.id).sort();
}

describeIfRls('RLS: server-written log tables', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let anon: SupabaseClient;
  const created: Record<string, string[]> = {
    auth_events: [],
    user_history: [],
    apple_shortcut_song_import_log: [],
  };
  const row: Record<string, string> = {};

  const seed = async (table: string, key: string, values: Record<string, unknown>) => {
    row[key] = await seedRow(fx.service, table, values);
    created[table].push(row[key]);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(createServiceClient(), 'admin', TAG);
    anon = anonClient();
    await seed('auth_events', 'event', {
      event_type: 'signin_failed',
      success: false,
      user_email: `${TAG}@rls.invalid`,
      user_id: fx.studentA1.userId,
    });
    await seed('user_history', 'history', {
      profile_id: fx.studentA1.id,
      changed_by: fx.teacherA.id,
      change_type: 'status_changed',
      notes: TAG,
    });
    const imp = { status: 'success', source: 'api', song_title: TAG };
    await seed('apple_shortcut_song_import_log', 'importA', {
      ...imp,
      user_id: fx.teacherA.userId,
    });
    await seed('apple_shortcut_song_import_log', 'importB', {
      ...imp,
      user_id: fx.teacherB.userId,
    });
  }, 90_000);

  afterAll(async () => {
    const service = createServiceClient();
    for (const [table, list] of Object.entries(created)) {
      if (list.length > 0) await service.from(table).delete().in('id', list);
    }
    if (admin) await service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  }, 90_000);

  describe.each([
    ['auth_events', 'event', { error_message: 'x' }],
    ['user_history', 'history', { notes: 'x' }],
  ])('%s', (table, key, patch) => {
    it('only an admin reads it', async () => {
      const wanted = [row[key]];
      expect(await ids(admin.client, table, wanted)).toEqual(wanted);
      expect(await ids(fx.teacherA.client, table, wanted)).toEqual([]);
      expect(await ids(fx.studentA1.client, table, wanted)).toEqual([]);
      expect(await ids(anon, table, wanted)).toEqual([]);
    });

    it('no session changes or deletes a row', async () => {
      for (const client of [admin.client, fx.teacherA.client]) {
        const upd = await client.from(table).update(patch).eq('id', row[key]).select('id');
        expect(upd.error).toBeNull();
        expect(upd.data ?? []).toEqual([]);
        const del = await client.from(table).delete().eq('id', row[key]).select('id');
        expect(del.data ?? []).toEqual([]);
      }
      expect(await ids(fx.service, table, [row[key]])).toEqual([row[key]]);
    });
  });

  it('auth_events and user_history refuse inserts from a session', async () => {
    const ev = await admin.client
      .from('auth_events')
      .insert({ event_type: 'signin_failed', success: false, user_email: `${TAG}-x@rls.invalid` });
    expect(ev.error?.code).toBe('42501');
    const hist = await fx.teacherA.client
      .from('user_history')
      .insert({ profile_id: fx.studentA1.id, change_type: 'status_changed', notes: TAG });
    expect(hist.error?.code).toBe('42501');
  });

  describe('apple_shortcut_song_import_log', () => {
    const t = 'apple_shortcut_song_import_log';
    it('each account sees only its own imports; admin and anon none', async () => {
      const both = [row.importA, row.importB];
      expect(await ids(fx.teacherA.client, t, both)).toEqual([row.importA]);
      expect(await ids(fx.teacherB.client, t, both)).toEqual([row.importB]);
      expect(await ids(admin.client, t, both)).toEqual([]);
      expect(await ids(anon, t, both)).toEqual([]);
    });

    it("A cannot log an import in B's name; own insert works", async () => {
      const base = { status: 'success', source: 'api', song_title: TAG };
      const bad = await fx.teacherA.client.from(t).insert({ ...base, user_id: fx.teacherB.userId });
      expect(bad.error?.code).toBe('42501');
      const ok = await fx.teacherA.client
        .from(t)
        .insert({ ...base, user_id: fx.teacherA.userId })
        .select('id')
        .single();
      expect(ok.error).toBeNull();
      created[t].push((ok.data as { id: string }).id);
    });
  });
});
