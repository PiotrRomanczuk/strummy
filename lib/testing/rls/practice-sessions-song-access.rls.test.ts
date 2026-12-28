/**
 * Who logs practice, and for which song (docs/PRD.md, 5.4; migration
 * 20261224152359). A session is added and changed by the person who practised:
 *   - an account with a role: a student, or staff keeping a log of their own.
 *     A parent and an account without a role keep none;
 *   - for a song they can open and that is not in the bin, or for no song.
 * A trigger adds the minutes up on the student's repertoire, so every refused
 * session also has to leave the repertoire as it was.
 *
 * Sessions for somebody else, their teacher included, are in
 * student-direct-writes.rls.test.ts; one case of it is repeated here, with the
 * two callers it leaves out: a parent who is nothing else and a signed-out one.
 *
 * Fixture: seedTwoTeachers (A–A1), a parent of student A1, an account without a
 * role and an admin. Each test makes its own song and its own sessions.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Caller = [who: string, user: () => SeededUser];

describeIfRls('practice sessions — who logs them, and for which song', () => {
  let fx: TwoTeacherFixture;
  let parent: SeededUser;
  let noRole: SeededUser;
  let admin: SeededUser;
  let anon: SupabaseClient;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const notes = `RLS practice songs ${token}`;

  const NO_LOG: Caller[] = [
    ['a parent', () => parent],
    ['an account without a role', () => noRole],
  ];
  const STAFF: Caller[] = [
    ['a teacher', () => fx.teacherA],
    ['an admin', () => admin],
  ];

  const draft = async () => {
    const id = await fx.seedSong('practice draft');
    await updateRow(fx.service, 'songs', id, { is_draft: true });
    return id;
  };
  const given = async (songId: string) => {
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentA1.id,
      song_id: songId,
    });
    return songId;
  };
  const binned = async (songId: string) => {
    await updateRow(fx.service, 'songs', songId, { deleted_at: new Date().toISOString() });
    return songId;
  };
  /** What a session can name; "they" is student A1. */
  const SONG = {
    'no song': async () => null,
    'a song from the library': () => fx.seedSong('practice library'),
    'a draft they were given': async () => given(await draft()),
    'a draft they were not given': draft,
    'a song in the bin': async () => binned(await fx.seedSong('practice bin')),
    'a song of their repertoire that is in the bin': async () =>
      binned(await given(await fx.seedSong('practice bin'))),
  };

  const session = (user: SeededUser, songId: string | null) => ({
    student_id: user.id,
    song_id: songId,
    duration_minutes: 10,
    notes,
  });

  /** The sessions of this test as stored, read with the service role. */
  const stored = async () => {
    const { data, error } = await fx.service
      .from('practice_sessions')
      .select('*')
      .eq('notes', notes);
    if (error) throw new Error(`read practice_sessions failed: ${error.message}`);
    return data;
  };

  /** Whose repertoire has the song, and the practice counted there. */
  const repertoire = async (songId: string | null) => {
    if (!songId) return [];
    const { data, error } = await fx.service
      .from('student_repertoire')
      .select('student_id, total_practice_minutes, practice_session_count')
      .eq('song_id', songId);
    if (error) throw new Error(`read student_repertoire failed: ${error.message}`);
    return data;
  };
  const counted = (user: SeededUser) => ({
    student_id: user.id,
    total_practice_minutes: 10,
    practice_session_count: 1,
  });

  const expectLogged = async (user: SeededUser, songId: string | null) => {
    const row = session(user, songId);
    const { error } = await user.client.from('practice_sessions').insert(row);
    expect(error).toBeNull();
    expect(await stored()).toEqual([expect.objectContaining(row)]);
    expect(await repertoire(songId)).toEqual(songId ? [counted(user)] : []);
  };

  // Sent without .select(): the SELECT policy can refuse reading the new row back
  // with the same code, and then a too wide INSERT policy would go unnoticed.
  const expectNotLogged = async (client: SupabaseClient, row: ReturnType<typeof session>) => {
    const before = await repertoire(row.song_id);
    const { error } = await client.from('practice_sessions').insert(row);
    expect(error?.code).toBe('42501');
    expect(await stored()).toEqual([]);
    expect(await repertoire(row.song_id)).toEqual(before);
  };

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    const add = (tag: string, flags: Record<string, boolean>) =>
      createSignedInRlsUser(fx.service, 'student', `practice-${tag}-${token}`, flags);
    parent = await add('parent', { is_student: false, is_parent: true });
    noRole = await add('no-role', { is_student: false });
    admin = await add('admin', { is_student: false, is_admin: true });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
  }, 60_000);

  afterEach(async () => {
    if (!fx) return;
    const { error } = await fx.service.from('practice_sessions').delete().eq('notes', notes);
    if (error) throw new Error(`cleanup practice_sessions failed: ${error.message}`);
  });

  // The repertoire rows go with the songs, and the child goes before the parent.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    for (const user of [parent, noRole, admin].filter(Boolean)) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`${user.email}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe('a new session', () => {
    it.each(['no song', 'a song from the library', 'a draft they were given'] as const)(
      'the student logs one with %s',
      async (song) => {
        await expectLogged(fx.studentA1, await SONG[song]());
      }
    );

    it.each([
      'a draft they were not given',
      'a song in the bin',
      'a song of their repertoire that is in the bin',
    ] as const)('the student cannot log one with %s', async (song) => {
      const row = session(fx.studentA1, await SONG[song]());
      await expectNotLogged(fx.studentA1.client, row);
    });

    it.each(STAFF)('%s logs one of their own', async (_who, user) => {
      await expectLogged(user(), await SONG['a song from the library']());
    });

    // An admin is the one role that still opens the songs in the bin.
    it('an admin cannot log one with a song in the bin', async () => {
      await expectNotLogged(admin.client, session(admin, await SONG['a song in the bin']()));
    });

    it.each(NO_LOG)('%s cannot log one, with a song or without', async (_who, user) => {
      const { client } = user();
      await expectNotLogged(client, session(user(), null));
      await expectNotLogged(client, session(user(), await SONG['a song from the library']()));
    });

    it.each<[string, () => SupabaseClient]>([
      ['another student', () => fx.studentB1.client],
      ['a parent', () => parent.client],
      ['a signed-out caller', () => anon],
    ])('%s cannot log one for the student', async (_who, client) => {
      await expectNotLogged(client(), session(fx.studentA1, null));
    });
  });

  // The app has no edit (a session is undone and logged again), the table does:
  // a changed session answers to the same rule as a new one.
  describe('a changed session', () => {
    /** A session of the user, which they read: what then refuses the change is its own policy. */
    const seedOwn = async (user: SeededUser) => {
      const row = session(user, null);
      const { data, error } = await fx.service
        .from('practice_sessions')
        .insert(row)
        .select('*')
        .single();
      if (error) throw new Error(`seed practice_sessions failed: ${error.message}`);
      const read = await user.client.from('practice_sessions').select('id').eq('id', data.id);
      expect(read.data).toEqual([{ id: data.id }]);
      return data;
    };
    const change = ({ client }: SeededUser, id: string, changes: Record<string, unknown>) =>
      client.from('practice_sessions').update(changes).eq('id', id);

    const expectUnchanged = async (user: SeededUser, changes: Record<string, unknown>) => {
      const row = await seedOwn(user);
      const { error } = await change(user, row.id, changes);
      expect(error?.code).toBe('42501');
      expect(await stored()).toEqual([row]);
    };

    it('the student changes the minutes and names a song from the library', async () => {
      const row = await seedOwn(fx.studentA1);
      const changes = {
        duration_minutes: 25,
        song_id: await SONG['a song from the library'](),
      };
      const { error } = await change(fx.studentA1, row.id, changes);
      expect(error).toBeNull();
      expect(await stored()).toEqual([{ ...row, ...changes, updated_at: expect.any(String) }]);
    });

    it.each<[who: string, song: keyof typeof SONG, user: () => SeededUser]>([
      ['the student', 'a draft they were not given', () => fx.studentA1],
      ['the student', 'a song in the bin', () => fx.studentA1],
      ['an admin', 'a song in the bin', () => admin],
    ])('%s cannot name %s', async (_who, song, user) => {
      await expectUnchanged(user(), { song_id: await SONG[song]() });
    });

    it.each(NO_LOG)('%s cannot change one', async (_who, user) => {
      await expectUnchanged(user(), { duration_minutes: 25 });
    });

    // The teacher reads their student's sessions, so only the update policy is left to refuse.
    it("a teacher cannot make their own session their student's", async () => {
      await expectUnchanged(fx.teacherA, { student_id: fx.studentA1.id });
    });
  });
});
