/**
 * Two texts written about a student, and the requests refused on them:
 *   - `lesson_transcripts`: what was said in a lesson, with people quoted by
 *     name. Another teacher, the lesson's student, the student's parent and a
 *     signed-out caller read, add, change and delete nothing. The migration's
 *     own suite, `lesson-transcripts.rls.test.ts`, has the first two reading;
 *   - `student_private_notes`: a signed-in user holds SELECT on the table and
 *     no other grant, so an UPDATE or a DELETE is refused before any row is
 *     looked up. Who reads a note, and the INSERT, are in
 *     `student-private-notes.rls.test.ts`.
 *
 * On the transcripts a refused UPDATE or DELETE is not an error, it matches no
 * rows, so every refusal ends by reading the rows back with the service client.
 * Each test gets a fresh row: a refusal that stops working fails its own case,
 * not the ones after it.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1, one lesson each), a parent of student
 * A1, and a second lesson of teacher A and A1 that has no transcript.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Caller = [string, () => SupabaseClient];

/** No row came back. An error is fine only as "permission denied", not as a broken query. */
function expectNoRows(result: { data: unknown[] | null; error: { code: string } | null }) {
  if (result.error) expect(result.error.code).toBe('42501');
  expect(result.data ?? []).toEqual([]);
}

describeIfRls('lesson transcripts and private notes: writes by other people, and parents', () => {
  let fx: TwoTeacherFixture;
  let parent: SeededUser;
  let anon: SupabaseClient;
  let bareLessonId: string;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  /** Inserts one row with the service role and returns it as stored. */
  const seed = async (table: string, values: Record<string, unknown>) => {
    const { data, error } = await fx.service.from(table).insert(values).select('*').single();
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
    return data;
  };

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    parent = await createSignedInRlsUser(fx.service, 'student', `texts-parent-${token}`, {
      is_student: false,
      is_parent: true,
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
    const bareLesson = await seed('lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `RLS texts lesson ${token}`,
      scheduled_at: new Date().toISOString(),
    });
    bareLessonId = bareLesson.id;
    // The student and the parent read the lesson, so an empty answer is about its transcript.
    for (const { client } of [fx.studentA1, parent]) {
      const { data } = await client.from('lessons').select('id').eq('id', fx.lessonA.id);
      expect(data).toEqual([{ id: fx.lessonA.id }]);
    }
  }, 60_000);

  // The lessons go with the fixture's accounts, and the child goes before the parent.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (parent) {
      const { error } = await fx.service.auth.admin.deleteUser(parent.userId);
      if (error) failures.push(`parent: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe('lesson_transcripts', () => {
    /** The transcript of lesson A, as stored. */
    let seeded: { id: string };

    const OTHERS: Caller[] = [
      ['another teacher', () => fx.teacherB.client],
      ["the lesson's student", () => fx.studentA1.client],
      ["the student's parent", () => parent.client],
      ['a signed-out caller', () => anon],
    ];

    const CHANGES = { body: 'changed', summary: 'changed' };
    const transcripts = (client: SupabaseClient) => client.from('lesson_transcripts');
    /** The `external_id` of every transcript made here, a forged one included. */
    const mark = (label: string) => `rls-${label}-${token}`;
    const transcriptOf = (lessonId: string, label: string) => ({
      lesson_id: lessonId,
      source: 'paste',
      external_id: mark(label),
      body: `RLS ${label} transcript`,
    });

    /** The transcripts of this run are exactly these, unchanged. */
    const expectStored = async (...rows: unknown[]) => {
      const { data, error } = await transcripts(fx.service)
        .select('*')
        .like('external_id', mark('%'))
        .order('created_at');
      expect(error).toBeNull();
      expect(data).toEqual(rows);
    };

    beforeEach(async () => {
      seeded = await seed('lesson_transcripts', transcriptOf(fx.lessonA.id, 'seeded'));
    });

    afterEach(async () => {
      if (!fx) return;
      const { error } = await transcripts(fx.service).delete().like('external_id', mark('%'));
      if (error) throw new Error(`cleanup lesson_transcripts failed: ${error.message}`);
    });

    it.each(OTHERS)('%s does not read the transcript', async (_who, client) => {
      expectNoRows(await transcripts(client()).select('id').eq('id', seeded.id));
      await expectStored(seeded);
    });

    // Sent for the lesson without a transcript: a lesson has at most one, so on the
    // other lesson the insert would fail even under a too wide policy. And without
    // .select(): the SELECT policy refuses reading the new row with the same code.
    it.each(OTHERS)('%s cannot add a transcript to the lesson', async (_who, client) => {
      const { error } = await transcripts(client()).insert(transcriptOf(bareLessonId, 'forged'));
      expect(error?.code).toBe('42501');
      await expectStored(seeded);
    });

    it.each(OTHERS)('%s cannot change the transcript', async (_who, client) => {
      expectNoRows(await transcripts(client()).update(CHANGES).eq('id', seeded.id).select('id'));
      await expectStored(seeded);
    });

    it.each(OTHERS)('%s cannot delete the transcript', async (_who, client) => {
      expectNoRows(await transcripts(client()).delete().eq('id', seeded.id).select('id'));
      await expectStored(seeded);
    });

    it("another teacher cannot move a transcript of their own to teacher A's lesson", async () => {
      const own = await seed('lesson_transcripts', transcriptOf(fx.lessonB.id, 'moved'));
      const { error } = await transcripts(fx.teacherB.client)
        .update({ lesson_id: bareLessonId })
        .eq('id', own.id);
      expect(error?.code).toBe('42501');
      await expectStored(seeded, own);
    });

    // The same requests as above, so the refusals are about the caller, not the request.
    it("the lesson's teacher reads, changes, moves, deletes and adds a transcript", async () => {
      const { client } = fx.teacherA;
      const oneRow = { error: null, data: [{ id: seeded.id }] };
      const read = await transcripts(client).select('id').eq('id', seeded.id);
      expect(read).toMatchObject(oneRow);
      const changed = await transcripts(client).update(CHANGES).eq('id', seeded.id).select('id');
      expect(changed).toMatchObject(oneRow);
      const moved = await transcripts(client)
        .update({ lesson_id: bareLessonId })
        .eq('id', seeded.id);
      expect(moved.error).toBeNull();
      await expectStored({
        ...seeded,
        ...CHANGES,
        lesson_id: bareLessonId,
        updated_at: expect.any(String),
      });
      const deleted = await transcripts(client).delete().eq('id', seeded.id).select('id');
      expect(deleted).toMatchObject(oneRow);
      const own = transcriptOf(bareLessonId, 'own');
      const added = await transcripts(client).insert(own);
      expect(added.error).toBeNull();
      await expectStored(expect.objectContaining(own));
    });
  });

  describe('student_private_notes', () => {
    /** The note about student A1, as stored. */
    let seeded: { profile_id: string };

    const SESSIONS: Caller[] = [
      ["the student's teacher", () => fx.teacherA.client],
      ['the student', () => fx.studentA1.client],
      ["the student's parent", () => parent.client],
    ];

    /** Postgres's own answer to a caller without the grant: no policy was asked. */
    const REFUSED_BY_GRANT = {
      code: '42501',
      message: 'permission denied for table student_private_notes',
    };

    const notes = (client: SupabaseClient) => client.from('student_private_notes');

    /** What is stored about student A1: a profile has at most one note. */
    const expectStored = async (...rows: unknown[]) => {
      const { data, error } = await notes(fx.service).select('*').eq('profile_id', fx.studentA1.id);
      expect(error).toBeNull();
      expect(data).toEqual(rows);
    };

    beforeEach(async () => {
      const note = { profile_id: fx.studentA1.id, notes: `RLS note ${token}` };
      seeded = await seed('student_private_notes', note);
    });

    // The leak check does not watch this table, so a failed delete has to throw here.
    afterEach(async () => {
      if (!fx) return;
      const { error } = await notes(fx.service).delete().eq('profile_id', fx.studentA1.id);
      if (error) throw new Error(`cleanup student_private_notes failed: ${error.message}`);
    });

    it.each(SESSIONS)('an UPDATE by %s is refused by the grant', async (_who, client) => {
      const { error } = await notes(client())
        .update({ notes: 'changed' })
        .eq('profile_id', seeded.profile_id);
      expect(error).toMatchObject(REFUSED_BY_GRANT);
      await expectStored(seeded);
    });

    it.each(SESSIONS)('a DELETE by %s is refused by the grant', async (_who, client) => {
      const { error } = await notes(client()).delete().eq('profile_id', seeded.profile_id);
      expect(error).toMatchObject(REFUSED_BY_GRANT);
      await expectStored(seeded);
    });

    // The same requests as above, so the refusals are about the caller, not the request.
    it('the service role sends both and they take effect', async () => {
      const changed = await notes(fx.service)
        .update({ notes: 'changed' })
        .eq('profile_id', seeded.profile_id);
      expect(changed.error).toBeNull();
      await expectStored({ ...seeded, notes: 'changed' });
      const deleted = await notes(fx.service).delete().eq('profile_id', seeded.profile_id);
      expect(deleted.error).toBeNull();
      await expectStored();
    });
  });
});
