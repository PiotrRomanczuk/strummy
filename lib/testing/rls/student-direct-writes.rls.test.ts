/**
 * Practice, repertoire and homework: which rows a signed-in person writes with
 * a plain request, and which only a function writes for them (ADR-0001: the
 * database is the boundary).
 *   - `practice_sessions`: a student logs their own practice. Another student,
 *     the student's teacher and their parent do not log it for them, and the
 *     two who read a session do not change or delete it;
 *   - `student_repertoire`: a student adds a song with
 *     `add_song_to_my_repertoire` and takes it back with
 *     `remove_song_from_my_repertoire`, and does neither on the table;
 *   - `assignments`: a student moves homework on with
 *     `student_update_assignment_status`, and does not set, change or delete it
 *     on the table. A teacher gives homework in their own name only and leaves
 *     another teacher's alone.
 *
 * A refused UPDATE or DELETE is not an error, it matches no rows, and a row the
 * caller cannot read looks the same. So teacher B is also student A1's parent:
 * as a parent B reads A1's rows, and only the write policy is left to refuse B.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1), that parent link and one song. Each
 * test writes its own rows: a refusal that stops working fails its own case,
 * not the ones after it.
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import { describeIfRls, seedTwoTeachers, updateRow, type TwoTeacherFixture } from './index';

type Table = 'practice_sessions' | 'student_repertoire' | 'assignments';
type Caller = [who: string, client: () => SupabaseClient];

/** No row came back. An error is fine only as "permission denied", not as a broken query. */
function expectNoRows(result: { data: unknown[] | null; error: { code: string } | null }) {
  if (result.error) expect(result.error.code).toBe('42501');
  expect(result.data ?? []).toEqual([]);
}

describeIfRls('practice, repertoire and homework — who writes the rows', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const student: Caller = ['the student', () => fx.studentA1.client];
  const teacher: Caller = ["the student's teacher", () => fx.teacherA.client];
  const parent: Caller = ["the student's parent, also a teacher,", () => fx.teacherB.client];

  /** What every row of this suite holds, a forged one included. The song is the suite's own. */
  const MARK: Record<Table, () => Record<string, string>> = {
    practice_sessions: () => ({ notes: `RLS practice ${token}` }),
    student_repertoire: () => ({ song_id: songId }),
    assignments: () => ({ title: `RLS homework ${token}` }),
  };

  // The rows the tests send. The last test of each table stores the same values the allowed way.
  const session = () => ({
    ...MARK.practice_sessions(),
    student_id: fx.studentA1.id,
    duration_minutes: 10,
  });
  const pick = () => ({
    ...MARK.student_repertoire(),
    student_id: fx.studentA1.id,
    added_by_student: true,
  });
  const homework = (teacherId = fx.teacherA.id, studentId = fx.studentA1.id) => ({
    ...MARK.assignments(),
    teacher_id: teacherId,
    student_id: studentId,
  });

  /** Every row of this suite in the table, read with the service role. */
  const stored = async (table: Table) => {
    const { data, error } = await fx.service.from(table).select('*').match(MARK[table]());
    if (error) throw new Error(`read ${table} failed: ${error.message}`);
    return data;
  };

  /**
   * Seeds a row and shows that the caller reads it: a write of theirs that then
   * matches no rows was refused by its own policy, not for want of a row.
   */
  const seedReadable = async (client: SupabaseClient, table: Table, values: object) => {
    const { data, error } = await fx.service.from(table).insert(values).select('*').single();
    if (error) throw new Error(`seed ${table} failed: ${error.message}`);
    const read = await client.from(table).select('id').eq('id', data.id);
    expect(read.data).toEqual([{ id: data.id }]);
    return data;
  };

  // Sent without .select(): the SELECT policy can refuse reading the new row back
  // with the same code, and then a too wide INSERT policy would go unnoticed.
  const expectInsertRefused = async (client: SupabaseClient, table: Table, values: object) => {
    const { error } = await client.from(table).insert(values);
    expect(error?.code).toBe('42501');
    expect(await stored(table)).toEqual([]);
  };

  const expectUpdateRefused = async (
    client: SupabaseClient,
    table: Table,
    values: object,
    changes: object
  ) => {
    const row = await seedReadable(client, table, values);
    expectNoRows(await client.from(table).update(changes).eq('id', row.id).select('id'));
    expect(await stored(table)).toEqual([row]);
  };

  const expectDeleteRefused = async (client: SupabaseClient, table: Table, values: object) => {
    const row = await seedReadable(client, table, values);
    expectNoRows(await client.from(table).delete().eq('id', row.id).select('id'));
    expect(await stored(table)).toEqual([row]);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'profiles', fx.teacherB.id, { is_parent: true });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: fx.teacherB.id });
    songId = await fx.seedSong('direct-writes');
  }, 60_000);

  afterEach(async () => {
    if (!songId) return; // beforeAll failed: no test wrote anything
    for (const table of Object.keys(MARK) as Table[]) {
      const { error } = await fx.service.from(table).delete().match(MARK[table]());
      if (error) throw new Error(`cleanup ${table} failed: ${error.message}`);
    }
  });

  // Every row belongs to a fixture account, so one that afterEach could not delete goes here.
  afterAll(async () => {
    await fx?.cleanup();
  }, 60_000);

  describe('practice_sessions', () => {
    const others: Caller[] = [['another student', () => fx.studentB1.client], teacher, parent];

    it.each(others)('%s cannot log practice for the student', async (_who, client) => {
      await expectInsertRefused(client(), 'practice_sessions', session());
    });

    it.each([teacher, parent])('%s cannot change a session', async (_who, client) => {
      const changes = { duration_minutes: 45 };
      await expectUpdateRefused(client(), 'practice_sessions', session(), changes);
    });

    it.each([teacher, parent])('%s cannot delete a session', async (_who, client) => {
      await expectDeleteRefused(client(), 'practice_sessions', session());
    });

    it('the student logs the same session themselves', async () => {
      const { error } = await fx.studentA1.client.from('practice_sessions').insert(session());
      expect(error).toBeNull();
      expect(await stored('practice_sessions')).toEqual([expect.objectContaining(session())]);
    });
  });

  describe('student_repertoire', () => {
    it('the student cannot add a song on the table', async () => {
      await expectInsertRefused(fx.studentA1.client, 'student_repertoire', pick());
    });

    it('the student cannot delete their own pick on the table', async () => {
      await expectDeleteRefused(fx.studentA1.client, 'student_repertoire', pick());
    });

    it('the same student adds the same song and takes it back with the two functions', async () => {
      const { client } = fx.studentA1;
      const added = await client.rpc('add_song_to_my_repertoire', { p_song_id: songId });
      expect(added.error).toBeNull();
      expect(await stored('student_repertoire')).toEqual([expect.objectContaining(pick())]);
      const removed = await client.rpc('remove_song_from_my_repertoire', { p_song_id: songId });
      expect(removed.error).toBeNull();
      expect(await stored('student_repertoire')).toEqual([]);
    });
  });

  describe('assignments', () => {
    const started = { status: 'in_progress' };

    it.each([
      ["their teacher's", () => fx.teacherA.id],
      ['their own', () => fx.studentA1.id],
    ])('the student cannot give themselves homework in %s name', async (_whose, teacherId) => {
      await expectInsertRefused(fx.studentA1.client, 'assignments', homework(teacherId()));
    });

    // B1 is B's own student, so only the name is wrong. A1 is A's: a policy that looked
    // at the teacher named in the row, and not at the caller, would accept that one.
    it.each([
      ["teacher A's", () => fx.studentA1.id],
      ["teacher B's", () => fx.studentB1.id],
    ])(
      "teacher B cannot give %s student homework in teacher A's name",
      async (_whose, studentId) => {
        const forged = homework(fx.teacherA.id, studentId());
        await expectInsertRefused(fx.teacherB.client, 'assignments', forged);
      }
    );

    it.each([student, parent])('%s cannot change the homework', async (_who, client) => {
      await expectUpdateRefused(client(), 'assignments', homework(), started);
    });

    it.each([student, parent])('%s cannot delete the homework', async (_who, client) => {
      await expectDeleteRefused(client(), 'assignments', homework());
    });

    it('the student starts the homework with student_update_assignment_status', async () => {
      const row = await seedReadable(fx.studentA1.client, 'assignments', homework());
      const { error } = await fx.studentA1.client.rpc('student_update_assignment_status', {
        p_assignment_id: row.id,
        p_new_status: started.status,
      });
      expect(error).toBeNull();
      const after = { ...row, ...started, updated_at: expect.any(String) };
      expect(await stored('assignments')).toEqual([after]);
    });

    it('teacher A gives the same homework in their own name', async () => {
      const { error } = await fx.teacherA.client.from('assignments').insert(homework());
      expect(error).toBeNull();
      expect(await stored('assignments')).toEqual([expect.objectContaining(homework())]);
    });
  });
});
