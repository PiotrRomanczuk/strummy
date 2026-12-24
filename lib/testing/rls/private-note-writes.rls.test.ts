/**
 * Who writes a private note (`student_private_notes`), and for which rows.
 *
 * Nobody writes that table directly: the text is sent as `profiles.notes` and
 * trg_profiles_move_private_notes moves it (function last defined in migration
 * 20261224152453). Every request that can carry `notes` is sent here by the
 * people who may not write the note of teacher A's student, then by those who
 * may write one:
 *   - an admin, a teacher of the student, a teacher for a student they add;
 *   - together with the row only: a request that skips a stored profile skips
 *     its note too, whoever sends it.
 * Who reads a note is in `__tests__/student-private-notes.rls.test.ts`.
 *
 * "Unchanged" is the whole stored note, `updated_at` included, read with the
 * service role. Requests are sent without `.select()`: reading the row back
 * would apply the SELECT policies of `profiles` as well.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1), a parent of A1, an admin and a
 * signed-out caller. The id of every student added here is made before the
 * insert, so afterAll deletes the row also when a test fails.
 */

import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client } from 'pg';

import { readRlsDbUrl } from './catalog';
import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Answer = PromiseLike<{ error: { code: string } | null }>;
type Send = (client: SupabaseClient, text: string) => Answer;
type Row = { id: string; notes: string } & Record<string, unknown>;
type Caller = [who: string, client: () => SupabaseClient];

const NOTE = 'RLS private note';
const TEXTS = ['Another text', '  '];

describeIfRls('private notes — who writes one, and for which rows', () => {
  let fx: TwoTeacherFixture;
  let parent: SeededUser;
  let admin: SeededUser;
  let anon: SupabaseClient;
  const addedIds: string[] = [];
  const token = `notes-${rlsRunId()}-${Date.now().toString(36)}`;

  const profiles = (client: SupabaseClient) => client.from('profiles');

  /** The one kind of profile a teacher may add. */
  const studentRow = (notes: string, id: string = randomUUID()): Row => {
    if (id !== fx.studentA1.id) addedIds.push(id);
    return { id, full_name: `RLS ${token}`, is_student: true, is_shadow: true, notes };
  };

  /** What is stored for a profile: the note, and the column the text is sent in. */
  const stored = async (id: string) => {
    const [note, profile] = await Promise.all([
      fx.service.from('student_private_notes').select('*').eq('profile_id', id).maybeSingle(),
      profiles(fx.service).select('notes').eq('id', id).maybeSingle(),
    ]);
    const error = note.error ?? profile.error;
    if (error) throw new Error(`read the note of ${id} failed: ${error.message}`);
    return { note: note.data, text: note.data?.notes ?? null, column: profile.data?.notes ?? null };
  };
  /** The text is the student's note, and the profile keeps none. */
  const expectNote = async (id: string, text: string | null) =>
    expect(await stored(id)).toMatchObject({ text, column: null });

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    parent = await createSignedInRlsUser(fx.service, 'student', `parent-${token}`, {
      is_student: false,
      is_parent: true,
    });
    admin = await createSignedInRlsUser(fx.service, 'admin', `admin-${token}`);
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
  }, 60_000);

  // Notes and links go with their profiles; the child goes before the parent.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    const { error } = await profiles(fx.service).delete().in('id', addedIds);
    if (error) failures.push(`added students: ${error.message}`);
    await fx.cleanup().catch((e: Error) => failures.push(e.message));
    for (const user of [parent, admin]) {
      if (!user) continue;
      const removed = await fx.service.auth.admin.deleteUser(user.userId);
      if (removed.error) failures.push(`deleteUser ${user.userId}: ${removed.error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  beforeEach(async () => {
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { notes: NOTE });
    await expectNote(fx.studentA1.id, NOTE);
  });

  describe("the note of teacher A's student stays when it is sent by", () => {
    /** Every request that can carry a note to A1's stored profile. */
    const REQUESTS: [what: string, send: Send][] = [
      ['an insert', (c, text) => profiles(c).insert(studentRow(text, fx.studentA1.id))],
      [
        'an upsert that skips stored rows',
        (c, text) =>
          profiles(c).upsert(studentRow(text, fx.studentA1.id), { ignoreDuplicates: true }),
      ],
      [
        'an upsert that skips rows stored under the same e-mail',
        (c, text) =>
          profiles(c).upsert(
            { ...studentRow(text, fx.studentA1.id), email: fx.studentA1.email },
            { onConflict: 'email', ignoreDuplicates: true }
          ),
      ],
      [
        'an upsert of a new student and this one',
        (c, text) =>
          profiles(c).upsert([studentRow(text), studentRow(text, fx.studentA1.id)], {
            ignoreDuplicates: true,
          }),
      ],
      [
        'an upsert that updates stored rows',
        (c, text) => profiles(c).upsert(studentRow(text, fx.studentA1.id)),
      ],
      [
        'teacher_update_student',
        (c, text) =>
          c.rpc('teacher_update_student', {
            p_student_id: fx.studentA1.id,
            p_changes: { notes: text },
          }),
      ],
      ['an update', (c, text) => profiles(c).update({ notes: text }).eq('id', fx.studentA1.id)],
    ];

    describe.each<Caller>([
      ['another teacher', () => fx.teacherB.client],
      ['another student', () => fx.studentB1.client],
      ['the student', () => fx.studentA1.client],
      ["the student's parent", () => parent.client],
      ['a signed-out caller', () => anon],
    ])('%s', (_who, client) => {
      it.each(REQUESTS)('in %s', async (what, send) => {
        const before = await stored(fx.studentA1.id);
        for (const text of TEXTS) {
          const { error } = await send(client(), text);
          // An update may also match no row at all; everything else is refused.
          if (error || what !== 'an update') expect(error?.code).toBe('42501');
          expect(await stored(fx.studentA1.id)).toEqual(before);
        }
      });
    });
  });

  describe('the people who may write a note', () => {
    it("the student's teacher saves and clears it", async () => {
      for (const [sent, text] of [
        ['By teacher A', 'By teacher A'],
        ['  ', null],
      ] as const) {
        const { error } = await fx.teacherA.client.rpc('teacher_update_student', {
          p_student_id: fx.studentA1.id,
          p_changes: { notes: sent },
        });
        expect(error).toBeNull();
        await expectNote(fx.studentA1.id, text);
      }
    });

    it.each<[string, (c: SupabaseClient, row: Row) => Answer]>([
      ['an insert', (c, row) => profiles(c).insert(row)],
      [
        'an upsert that skips stored rows',
        (c, row) => profiles(c).upsert(row, { ignoreDuplicates: true }),
      ],
      ['an upsert that updates stored rows', (c, row) => profiles(c).upsert(row)],
    ])('a teacher adds a student with a note, in %s', async (_what, send) => {
      const row = studentRow('For my new student');
      expect((await send(fx.teacherB.client, row)).error).toBeNull();
      await expectNote(row.id, row.notes);
      // Only a teacher of the student reads the note, so the student is theirs.
      const read = await fx.teacherB.client
        .from('student_private_notes')
        .select('notes')
        .eq('profile_id', row.id);
      expect(read.data).toEqual([{ notes: row.notes }]);
    });

    it('a list writes the note of the student it adds, not of the one it skips', async () => {
      const added = studentRow('For the student who is added');
      const { error } = await profiles(fx.teacherA.client).upsert(
        [added, studentRow('For the student who is skipped', fx.studentA1.id)],
        { ignoreDuplicates: true }
      );
      expect(error).toBeNull();
      await expectNote(added.id, added.notes);
      await expectNote(fx.studentA1.id, NOTE);
    });

    it.each<Caller>([
      ["the student's teacher", () => fx.teacherA.client],
      ['an admin', () => admin.client],
      ['the service role', () => fx.service],
    ])('%s skips a stored profile together with its note', async (_who, client) => {
      const before = await stored(fx.studentA1.id);
      for (const text of TEXTS) {
        const row = studentRow(text, fx.studentA1.id);
        const { error } = await profiles(client()).upsert(row, { ignoreDuplicates: true });
        expect(error).toBeNull();
        expect(await stored(fx.studentA1.id)).toEqual(before);
      }
    });

    it.each<Caller>([
      ['an admin', () => admin.client],
      ['the service role', () => fx.service],
    ])('%s adds, changes and clears a note', async (_who, client) => {
      const row = studentRow('First');
      expect((await profiles(client()).insert(row)).error).toBeNull();
      await expectNote(row.id, 'First');
      expect((await profiles(client()).upsert({ ...row, notes: 'Second' })).error).toBeNull();
      await expectNote(row.id, 'Second');
      const update = profiles(client()).update({ notes: 'Third' }).eq('id', row.id);
      expect((await update).error).toBeNull();
      await expectNote(row.id, 'Third');
      expect((await profiles(client()).upsert({ ...row, notes: ' ' })).error).toBeNull();
      await expectNote(row.id, null);
    });
  });

  // Sent as the owner of the table, whom row-level security does not hold back:
  // only the trigger's own rule is left, as inside a SECURITY DEFINER function.
  (readRlsDbUrl() ? describe : describe.skip)('the rule of the trigger on its own', () => {
    let one: Client;
    let two: Client;
    const connect = async () => {
      const client = new Client({ connectionString: readRlsDbUrl() ?? undefined });
      await client.connect();
      return client;
    };
    const UPDATE = 'update public.profiles set notes = $2 where id = $1';
    const UPSERT = `insert into public.profiles (id, is_student, is_shadow, notes) values ($1, true, true, $2)
      on conflict (id) do update set notes = excluded.notes`;

    beforeAll(async () => {
      one = await connect();
      two = await connect();
    }, 30_000);
    afterAll(async () => {
      await one?.end();
      await two?.end();
    });
    afterEach(() => one.query('rollback'));

    const signedIn = (user: SeededUser) => ({ role: 'authenticated', sub: user.userId });
    /** Runs both statements as the caller and returns what the note is then, or the refusal. */
    const writeAs = async (claims: object | null) => {
      const outcome: string[] = [];
      await one.query("select set_config('request.jwt.claims', $1, true)", [
        claims ? JSON.stringify(claims) : '',
      ]);
      for (const sql of [UPDATE, UPSERT]) {
        await one.query('savepoint sent');
        try {
          await one.query(sql, [fx.studentA1.id, `By ${outcome.length}`]);
          const { rows } = await one.query(
            'select notes from public.student_private_notes where profile_id = $1',
            [fx.studentA1.id]
          );
          outcome.push(rows[0].notes);
        } catch (error) {
          outcome.push((error as { code: string }).code);
          await one.query('rollback to savepoint sent');
        }
      }
      return outcome;
    };

    it.each<[string, () => object | null]>([
      ["the student's teacher", () => signedIn(fx.teacherA)],
      ['an admin', () => signedIn(admin)],
      ['the service role', () => ({ role: 'service_role' })],
      ['a session outside a request', () => null],
    ])('%s writes the note', async (_who, claims) => {
      await one.query('begin');
      expect(await writeAs(claims())).toEqual(['By 0', 'By 1']);
    });

    it.each<[string, () => object]>([
      ['another teacher', () => signedIn(fx.teacherB)],
      ['the student', () => signedIn(fx.studentA1)],
      ["the student's parent", () => signedIn(parent)],
      ['a signed-out caller', () => ({ role: 'anon' })],
      ['an unknown caller', () => ({ sub: fx.studentA1.userId })],
    ])('%s is refused', async (_who, claims) => {
      await one.query('begin');
      expect(await writeAs(claims())).toEqual(['42501', '42501']);
    });

    it('a teacher whose collaboration with the student has ended is refused', async () => {
      await one.query('begin');
      await one.query(
        `update public.teacher_student_links set ended_at = created_at + interval '1 second'
          where teacher_id = $1 and student_id = $2`,
        [fx.teacherA.id, fx.studentA1.id]
      );
      expect(await writeAs(signedIn(fx.teacherA))).toEqual(['42501', '42501']);
    });

    it('a stored profile that a request skips cannot be deleted before the request ends', async () => {
      await one.query('begin');
      await one.query(
        `insert into public.profiles (id, is_student, is_shadow, notes) values ($1, true, true, $2)
          on conflict (id) do nothing`,
        [fx.studentA1.id, 'Text that is skipped']
      );
      // The lock that deleting the profile would take.
      await expect(
        two.query('select 1 from public.profiles where id = $1 for update nowait', [
          fx.studentA1.id,
        ])
      ).rejects.toMatchObject({ code: '55P03' });
    });
  });
});
