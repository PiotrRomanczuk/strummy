/**
 * Who may write `lessons` and `lesson_songs` with a request to the table itself,
 * the way a browser could send it past the app: the lesson's teacher and an
 * admin. Another teacher, the lesson's student, the student's parent and a
 * signed-out caller add, change and delete nothing. Only an admin removes a
 * lesson for good; the app archives it (permanent-delete-admin-only.rls.test.ts).
 * What the app's own handlers answer is in `__tests__/lessons.rls.test.ts`.
 *
 * The other teacher teaches the same student, so only the lesson's `teacher_id`
 * tells the two apart.
 *
 * A refused UPDATE or DELETE is not an error, it matches no rows, so every
 * refusal ends by reading the rows back with the service client. Each test gets
 * fresh rows: a refusal that stops working fails its own case, not the ones
 * after it.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1, one lesson each), teacher B linked to
 * student A1 as well, a parent of A1 and an admin.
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

type Table = 'lessons' | 'lesson_songs';
type Label = 'seeded' | 'added';
type Values = Record<string, unknown>;
type Caller = [who: string, client: () => SupabaseClient];

/** The column that holds this run's token in every row made here, a forged one included. */
const MARKED: Record<Table, string> = { lessons: 'title', lesson_songs: 'notes' };

/** What a caller writes over a row. */
const CHANGES: Record<Table, Values> = {
  lessons: { notes: 'changed' },
  lesson_songs: { status: 'mastered' },
};

/** Postgres's own answer to a new or changed row that no policy accepts. */
const refusedByPolicy = (table: Table) => ({
  code: '42501',
  message: `new row violates row-level security policy for table "${table}"`,
});

/**
 * No row matched. An error counts as a refusal only when it is Postgres's own
 * "permission denied": a trigger on `lessons` raises the same code, and it runs
 * only on a row that a policy let through.
 */
function expectNoRows(table: Table, result: { data: unknown[] | null; error: unknown }) {
  if (result.error) {
    const message = `permission denied for table ${table}`;
    expect(result.error).toMatchObject({ code: '42501', message });
  }
  expect(result.data ?? []).toEqual([]);
}

describeIfRls('lessons and lesson songs: who may write them directly', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let parent: SeededUser;
  let anon: SupabaseClient;
  let songs: Record<Label, string>;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const mark = (label: Label) => `RLS direct ${label} ${token}`;

  const WRITERS: Caller[] = [
    ["the lesson's teacher", () => fx.teacherA.client],
    ['an admin', () => admin.client],
  ];
  const OTHERS: Caller[] = [
    ['another teacher of the student', () => fx.teacherB.client],
    ["the lesson's student", () => fx.studentA1.client],
    ["the student's parent", () => parent.client],
    ['a signed-out caller', () => anon],
  ];

  /** A lesson of teacher A with student A1, or a song on one. A song is on a lesson only once. */
  const ROW: Record<Table, (label: Label) => Values> = {
    lessons: (label) => ({
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      scheduled_at: '2030-05-01T10:00:00+00:00',
      title: mark(label),
    }),
    lesson_songs: (label) => ({
      lesson_id: fx.lessonA.id,
      song_id: songs[label],
      notes: mark(label),
    }),
  };

  /** Inserts one row with the service role and returns it as stored. */
  const seed = async (table: Table, values: Values) => {
    const { data, error } = await fx.service.from(table).insert(values).select('*').single();
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
    return data;
  };

  /** The rows of this run are exactly these, unchanged. */
  const expectStored = async (table: Table, ...rows: unknown[]) => {
    const { data, error } = await fx.service
      .from(table)
      .select('*')
      .like(MARKED[table], `%${token}`)
      .order('created_at');
    expect(error).toBeNull();
    expect(data).toEqual(rows);
  };

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `direct-admin-${token}`);
    parent = await createSignedInRlsUser(fx.service, 'student', `direct-parent-${token}`, {
      is_student: false,
      is_parent: true,
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
    });
    songs = {
      seeded: await fx.seedSong('direct-seeded'),
      added: await fx.seedSong('direct-added'),
    };
  }, 60_000);

  afterEach(async () => {
    if (!fx) return;
    for (const [table, column] of Object.entries(MARKED)) {
      const { error } = await fx.service.from(table).delete().like(column, `%${token}`);
      if (error) throw new Error(`cleanup ${table} failed: ${error.message}`);
    }
  });

  // The fixture's lessons and the link go with the accounts, and the child goes before the parent.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    for (const user of [parent, admin]) {
      if (!user) continue; // the setup failed before this account
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`${user.email}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe.each(['lessons', 'lesson_songs'] as const)('%s', (table) => {
    /** Teacher A's row, as stored. */
    let seeded: { id: string };

    // The insert goes without .select(): reading the new row back can be refused with
    // the same code, and that would hide a too wide INSERT policy.
    const add = (client: SupabaseClient) => client.from(table).insert(ROW[table]('added'));
    const change = (client: SupabaseClient) =>
      client.from(table).update(CHANGES[table]).eq('id', seeded.id).select('id');
    const remove = (client: SupabaseClient) =>
      client.from(table).delete().eq('id', seeded.id).select('id');

    beforeEach(async () => {
      seeded = await seed(table, ROW[table]('seeded'));
    });

    // So an empty answer to the student's UPDATE or DELETE is not just an empty read.
    it("the lesson's student reads the row", async () => {
      const { data } = await fx.studentA1.client.from(table).select('id').eq('id', seeded.id);
      expect(data).toEqual([{ id: seeded.id }]);
    });

    it.each(OTHERS)('%s cannot add a row', async (_who, client) => {
      const { error } = await add(client());
      expect(error?.code).toBe('42501');
      await expectStored(table, seeded);
    });

    it.each(OTHERS)('%s cannot change the row', async (_who, client) => {
      expectNoRows(table, await change(client()));
      await expectStored(table, seeded);
    });

    it.each(OTHERS)('%s cannot delete the row', async (_who, client) => {
      expectNoRows(table, await remove(client()));
      await expectStored(table, seeded);
    });

    // The same requests as above, so the refusals are about the caller, not the request.
    it.each(WRITERS)('%s adds and changes a row', async (_who, client) => {
      const oneRow = { error: null, data: [{ id: seeded.id }] };
      const changed = { ...seeded, ...CHANGES[table], updated_at: expect.any(String) };
      const added = expect.objectContaining(ROW[table]('added'));
      expect((await add(client())).error).toBeNull();
      expect(await change(client())).toMatchObject(oneRow);
      await expectStored(table, changed, added);
    });

    it.each(WRITERS)('%s deletes a row, a lesson only as an admin', async (who, client) => {
      const removed = await remove(client());
      if (table === 'lessons' && who !== 'an admin') {
        expectNoRows(table, removed);
        await expectStored(table, seeded);
        return;
      }
      expect(removed).toMatchObject({ error: null, data: [{ id: seeded.id }] });
      await expectStored(table);
    });
  });

  describe('between the two teachers of the student', () => {
    /** Puts teacher B's name on a lesson. */
    const giveToB = (client: SupabaseClient, lesson: { id: string }) =>
      client.from('lessons').update({ teacher_id: fx.teacherB.id }).eq('id', lesson.id);

    it("teacher B cannot take teacher A's lesson over", async () => {
      const lesson = await seed('lessons', ROW.lessons('seeded'));
      expectNoRows('lessons', await giveToB(fx.teacherB.client, lesson).select('id'));
      await expectStored('lessons', lesson);
    });

    it('teacher A cannot hand a lesson over to teacher B, an admin can', async () => {
      const lesson = await seed('lessons', ROW.lessons('seeded'));
      const byTeacher = await giveToB(fx.teacherA.client, lesson);
      expect(byTeacher.error).toMatchObject(refusedByPolicy('lessons'));
      await expectStored('lessons', lesson);
      const byAdmin = await giveToB(admin.client, lesson);
      expect(byAdmin.error).toBeNull();
      const given = { teacher_id: fx.teacherB.id, updated_at: expect.any(String) };
      await expectStored('lessons', { ...lesson, ...given });
    });

    it("teacher B moves a song to another lesson of their own, not to teacher A's", async () => {
      const own = await seed('lessons', {
        ...ROW.lessons('added'),
        teacher_id: fx.teacherB.id,
        student_id: fx.studentB1.id,
      });
      const song = await seed('lesson_songs', {
        ...ROW.lesson_songs('added'),
        lesson_id: fx.lessonB.id,
      });
      const moveTo = (lesson: { id: string }) =>
        fx.teacherB.client.from('lesson_songs').update({ lesson_id: lesson.id }).eq('id', song.id);
      expect((await moveTo(fx.lessonA)).error).toMatchObject(refusedByPolicy('lesson_songs'));
      await expectStored('lesson_songs', song);
      expect((await moveTo(own)).error).toBeNull();
      const moved = { lesson_id: own.id, updated_at: expect.any(String) };
      await expectStored('lesson_songs', { ...song, ...moved });
    });
  });
});
