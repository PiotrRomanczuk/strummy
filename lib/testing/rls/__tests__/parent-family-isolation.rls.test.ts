/**
 * RLS acceptance tests for the family panel (#2729, covers #1103, #1108,
 * #1232): a parent reads their OWN child's lessons, homework, practice,
 * repertoire and songs — and nothing of another family's — and writes none
 * of it.
 *
 * Fixture: teacher A teaches child A1 (parent PA), teacher B teaches child B1
 * (parent PB). Every table gets one row per child; the parents are linked via
 * profiles.parent_id. Cleanup deletes every seeded row by id; the parent link
 * goes first so deleting a parent does not trip on its child.
 */

import {
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

type Tables = 'assignments' | 'practice_sessions' | 'student_repertoire';
const SEEDED = 'rls-parent-family';

describeIfRls('parent family panel — own child only, read only', () => {
  let fx: TwoTeacherFixture;
  let parentA: SeededUser;
  let parentB: SeededUser;
  let noChildParent: SeededUser;
  let songA: string;
  let songB: string;
  const rows: Record<Tables, { a: string; b: string }> = {
    assignments: { a: '', b: '' },
    practice_sessions: { a: '', b: '' },
    student_repertoire: { a: '', b: '' },
  };

  const makeParent = (tag: string) =>
    createSignedInRlsUser(fx.service, 'student', `${tag}-${Date.now()}`, {
      is_student: false,
      is_parent: true,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    [parentA, parentB, noChildParent] = await Promise.all([
      makeParent('fam-a'),
      makeParent('fam-b'),
      makeParent('fam-none'),
    ]);
    for (const [parent, child] of [
      [parentA, fx.studentA1],
      [parentB, fx.studentB1],
    ] as const) {
      const { error } = await fx.service
        .from('profiles')
        .update({ parent_id: parent.id })
        .eq('id', child.id);
      if (error) throw new Error(`link parent failed: ${error.message}`);
    }
    songA = await fx.seedSong('family-a');
    songB = await fx.seedSong('family-b');

    const sides = [
      { key: 'a', teacher: fx.teacherA, student: fx.studentA1, song: songA },
      { key: 'b', teacher: fx.teacherB, student: fx.studentB1, song: songB },
    ] as const;
    for (const { key, teacher, student, song } of sides) {
      rows.assignments[key] = await seedRow(fx.service, 'assignments', {
        teacher_id: teacher.id,
        student_id: student.id,
        title: `${SEEDED} homework ${key}`,
        status: 'not_started',
      });
      rows.practice_sessions[key] = await seedRow(fx.service, 'practice_sessions', {
        student_id: student.id,
        duration_minutes: 10,
        notes: SEEDED,
      });
      rows.student_repertoire[key] = await seedRow(fx.service, 'student_repertoire', {
        student_id: student.id,
        song_id: song,
        current_status: 'to_learn',
      });
    }
  }, 90_000);

  afterAll(async () => {
    const failures: string[] = [];
    for (const [table, ids] of Object.entries(rows)) {
      const { error } = await fx.service
        .from(table)
        .delete()
        .in('id', [ids.a, ids.b].filter(Boolean));
      if (error) failures.push(`${table}: ${error.message}`);
    }
    await fx?.service
      .from('profiles')
      .update({ parent_id: null })
      .in('id', [fx.studentA1.id, fx.studentB1.id]);
    for (const parent of [parentA, parentB, noChildParent]) {
      if (!parent) continue;
      const { error } = await fx.service.auth.admin.deleteUser(parent.userId);
      if (error) failures.push(`parent ${parent.email}: ${error.message}`);
    }
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  const idsIn = async (parent: SeededUser, table: string, ids: string[]) => {
    const { data, error } = await parent.client.from(table).select('id').in('id', ids);
    expect(error).toBeNull();
    return (data ?? []).map((row) => row.id as string).sort();
  };

  it.each(['assignments', 'practice_sessions', 'student_repertoire'] as const)(
    '%s: each parent reads their own child row and never the other family’s',
    async (table) => {
      const { a, b } = rows[table];
      expect(await idsIn(parentA, table, [a, b])).toEqual([a]);
      expect(await idsIn(parentB, table, [a, b])).toEqual([b]);
    }
  );

  it('lessons: each parent reads their own child’s lesson only', async () => {
    const ids = [fx.lessonA.id, fx.lessonB.id];
    expect(await idsIn(parentA, 'lessons', ids)).toEqual([fx.lessonA.id]);
    expect(await idsIn(parentB, 'lessons', ids)).toEqual([fx.lessonB.id]);
  });

  it('profiles: a parent sees the child profile and no other student or teacher', async () => {
    const everyone = [fx.studentA1.id, fx.studentB1.id, fx.teacherA.id, fx.teacherB.id, parentB.id];
    const { data, error } = await parentA.client.from('profiles').select('id').in('id', everyone);
    expect(error).toBeNull();
    expect((data ?? []).map((row) => row.id)).toEqual([fx.studentA1.id]);
  });

  it('a parent with no linked child reads none of it', async () => {
    for (const table of ['assignments', 'practice_sessions', 'student_repertoire', 'lessons']) {
      const { data, error } = await noChildParent.client.from(table).select('id').limit(5);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
  });

  it('a student is not shown a sibling’s family data through the parent link', async () => {
    // A1 is a child of parent A, but A1 reads only their own rows (not B1's).
    const { data } = await fx.studentA1.client
      .from('assignments')
      .select('id')
      .in('id', [rows.assignments.a, rows.assignments.b]);
    expect((data ?? []).map((row) => row.id)).toEqual([rows.assignments.a]);
  });

  it('a parent cannot create, change or delete the child’s homework, lessons or practice', async () => {
    const hw = rows.assignments.a;
    const inserted = await parentA.client.from('assignments').insert({
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `${SEEDED} parent-made`,
      status: 'not_started',
    });
    expect(inserted.error).not.toBeNull();

    for (const [table, id] of [
      ['assignments', hw],
      ['lessons', fx.lessonA.id],
      ['practice_sessions', rows.practice_sessions.a],
      ['student_repertoire', rows.student_repertoire.a],
    ] as const) {
      const updated = await parentA.client
        .from(table)
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id');
      expect(updated.data ?? []).toEqual([]);
      const deleted = await parentA.client.from(table).delete().eq('id', id).select('id');
      expect(deleted.data ?? []).toEqual([]);
    }

    const { data } = await fx.service.from('assignments').select('title, status').eq('id', hw);
    expect(data).toEqual([{ title: `${SEEDED} homework a`, status: 'not_started' }]);
    const { data: stray } = await fx.service
      .from('assignments')
      .select('id')
      .eq('title', `${SEEDED} parent-made`);
    expect(stray).toEqual([]);
  });

  it('a parent cannot re-link another family’s child to themselves', async () => {
    const { data } = await parentA.client
      .from('profiles')
      .update({ parent_id: parentA.id })
      .eq('id', fx.studentB1.id)
      .select('id');
    expect(data ?? []).toEqual([]);
    const { data: child } = await fx.service
      .from('profiles')
      .select('parent_id')
      .eq('id', fx.studentB1.id)
      .single();
    expect(child?.parent_id).toBe(parentB.id);
  });

  it('unlinking the child (teacher “remove parent”) cuts the parent off at once', async () => {
    const { error } = await fx.service
      .from('profiles')
      .update({ parent_id: null })
      .eq('id', fx.studentA1.id);
    expect(error).toBeNull();
    try {
      expect(await idsIn(parentA, 'assignments', [rows.assignments.a])).toEqual([]);
      expect(await idsIn(parentA, 'lessons', [fx.lessonA.id])).toEqual([]);
    } finally {
      await fx.service.from('profiles').update({ parent_id: parentA.id }).eq('id', fx.studentA1.id);
    }
  });
});
