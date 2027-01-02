/**
 * RLS acceptance tests for migration 20261203132000: a teacher reaches only
 * their own students' practice_sessions and student_repertoire rows, an admin
 * reaches everyone's, and a student changes only student_notes and
 * difficulty_rating in their own repertoire.
 *
 * Fixture: teacher A teaches student A1, teacher B teaches student B1. Each
 * table gets one row for A1 and one for B1, deleted by id in afterAll.
 */

import {
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

type Client = TwoTeacherFixture['service'];
const SEEDED = 'rls-seeded';

describeIfRls('teacher sees only own students in practice sessions and repertoire', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let songId: string;
  let songId2: string;
  const practice = { a: '', b: '' };
  const repertoire = { a: '', b: '' };
  const extraRepertoire: string[] = [];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `prac-rep-admin-${Date.now()}`);
    songId = await fx.seedSong('practice-repertoire');
    songId2 = await fx.seedSong('practice-repertoire-2');
    const sr = (student: string) => ({
      student_id: student,
      song_id: songId,
      teacher_notes: SEEDED,
      current_status: 'to_learn',
    });
    repertoire.a = await seedRow(fx.service, 'student_repertoire', sr(fx.studentA1.id));
    repertoire.b = await seedRow(fx.service, 'student_repertoire', sr(fx.studentB1.id));
    const ps = (student: string) => ({ student_id: student, duration_minutes: 10, notes: SEEDED });
    practice.a = await seedRow(fx.service, 'practice_sessions', ps(fx.studentA1.id));
    practice.b = await seedRow(fx.service, 'practice_sessions', ps(fx.studentB1.id));
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    const del = async (table: string, ids: string[]) => {
      const live = ids.filter(Boolean);
      if (live.length === 0) return;
      const { error } = await fx.service.from(table).delete().in('id', live);
      if (error) failures.push(`${table}: ${error.message}`);
    };
    await del('practice_sessions', [practice.a, practice.b]);
    await del('student_repertoire', [repertoire.a, repertoire.b, ...extraRepertoire]);
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  const visible = async (client: Client, table: string, ids: { a: string; b: string }) => {
    const { data, error } = await client.from(table).select('id').in('id', [ids.a, ids.b]);
    expect(error).toBeNull();
    return (data ?? []).map((r: { id: string }) => r.id).sort();
  };

  const repertoireRow = async (id: string) => {
    const { data } = await fx.service
      .from('student_repertoire')
      .select('teacher_notes, current_status, song_id, student_notes, difficulty_rating')
      .eq('id', id)
      .single();
    return data as Record<string, unknown>;
  };

  it.each([
    ['practice_sessions', practice],
    ['student_repertoire', repertoire],
  ] as const)("%s: teacher A sees own student's row, not teacher B's", async (table, ids) => {
    expect(await visible(fx.teacherA.client, table, ids)).toEqual([ids.a]);
    expect(await visible(fx.teacherB.client, table, ids)).toEqual([ids.b]);
  });

  it.each([
    ['practice_sessions', practice],
    ['student_repertoire', repertoire],
  ] as const)('%s: admin sees both rows; student sees only own', async (table, ids) => {
    expect(await visible(admin.client, table, ids)).toEqual([ids.a, ids.b].sort());
    expect(await visible(fx.studentA1.client, table, ids)).toEqual([ids.a]);
  });

  it("student_repertoire: teacher A cannot change or delete teacher B's student's row", async () => {
    await fx.teacherA.client
      .from('student_repertoire')
      .update({ teacher_notes: 'overwritten' })
      .eq('id', repertoire.b);
    await fx.teacherA.client.from('student_repertoire').delete().eq('id', repertoire.b);
    expect((await repertoireRow(repertoire.b))?.teacher_notes).toBe(SEEDED);
  });

  it("student_repertoire: teacher A cannot insert for teacher B's student, can for own", async () => {
    const foreign = await fx.teacherA.client
      .from('student_repertoire')
      .insert({ student_id: fx.studentB1.id, song_id: songId2 })
      .select('id');
    expect(foreign.error).not.toBeNull();
    extraRepertoire.push(...(foreign.data ?? []).map((r: { id: string }) => r.id));

    const own = await fx.teacherA.client
      .from('student_repertoire')
      .insert({ student_id: fx.studentA1.id, song_id: songId2 })
      .select('id');
    expect(own.error).toBeNull();
    extraRepertoire.push(...(own.data ?? []).map((r: { id: string }) => r.id));
  });

  it('student_repertoire: teacher A updates own student row, cannot move it to B1', async () => {
    const own = await fx.teacherA.client
      .from('student_repertoire')
      .update({ current_status: 'started' })
      .eq('id', repertoire.a)
      .select('id');
    expect(own.data).toHaveLength(1);
    const moved = await fx.teacherA.client
      .from('student_repertoire')
      .update({ student_id: fx.studentB1.id })
      .eq('id', repertoire.a);
    expect(moved.error).not.toBeNull();
    await fx.service
      .from('student_repertoire')
      .update({ current_status: 'to_learn' })
      .eq('id', repertoire.a);
  });

  it('student_repertoire: student changes notes and difficulty only', async () => {
    const allowed = await fx.studentA1.client
      .from('student_repertoire')
      .update({ student_notes: 'my notes', difficulty_rating: 3 })
      .eq('id', repertoire.a)
      .select('id');
    expect(allowed.error).toBeNull();
    expect(allowed.data).toHaveLength(1);

    for (const change of [
      { current_status: 'mastered' },
      { teacher_notes: 'student wrote this' },
      { song_id: songId2 },
      { student_notes: 'sneaky', current_status: 'mastered' },
    ]) {
      const { error } = await fx.studentA1.client
        .from('student_repertoire')
        .update(change)
        .eq('id', repertoire.a);
      expect(error?.code).toBe('42501');
    }
    expect(await repertoireRow(repertoire.a)).toMatchObject({
      teacher_notes: SEEDED,
      current_status: 'to_learn',
      song_id: songId,
      student_notes: 'my notes',
      difficulty_rating: 3,
    });
  });

  it('practice_sessions: a student session still updates own repertoire metrics', async () => {
    const { data, error } = await fx.studentA1.client
      .from('practice_sessions')
      .insert({ student_id: fx.studentA1.id, song_id: songId, duration_minutes: 7 })
      .select('id')
      .single();
    expect(error).toBeNull();
    const sessionId = (data as { id: string }).id;
    const { data: row } = await fx.service
      .from('student_repertoire')
      .select('total_practice_minutes')
      .eq('id', repertoire.a)
      .single();
    expect((row as { total_practice_minutes: number }).total_practice_minutes).toBe(7);
    await fx.service.from('practice_sessions').delete().eq('id', sessionId);
  });
});
