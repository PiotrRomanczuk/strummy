/**
 * RLS acceptance tests for migration 20261203200000 (OpenProject 1477): a teacher reaches only their own
 * students' private notes, feature access and preferences; an admin reaches everyone's; a student still reads
 * their own features and preferences.
 *
 * Fixture: teacher A teaches student A1, teacher B teaches student B1 (one lesson each, which writes the
 * teacher_student_links row). Every seeded row belongs to a fixture student, so deleting the fixture's users
 * cascades them away; the extra admin is deleted in afterAll.
 */

import {
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

type Client = TwoTeacherFixture['service'];
const FEATURE = 'rls-own-students-feature';

describeIfRls('teacher sees only own students in notes, feature access and preferences', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let a1: string;
  let b1: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `notes-feat-admin-${Date.now()}`);
    a1 = fx.studentA1.id;
    b1 = fx.studentB1.id;
    const seed = async (table: string, rows: object[]) => {
      const { error } = await fx.service.from(table).insert(rows);
      if (error) throw new Error(`seed ${table}: ${error.message}`);
    };
    await seed('student_private_notes', [
      { profile_id: a1, notes: 'note A1' },
      { profile_id: b1, notes: 'note B1' },
    ]);
    await seed('student_feature_access', [
      { student_id: a1, feature_key: FEATURE },
      { student_id: b1, feature_key: FEATURE },
    ]);
    await seed('user_preferences', [
      { profile_id: a1, goals: ['a1'] },
      { profile_id: b1, goals: ['b1'] },
    ]);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  const owners = async (client: Client, table: string, column: string) => {
    const { data, error } = await client.from(table).select(column).in(column, [a1, b1]);
    expect(error).toBeNull();
    return ((data ?? []) as unknown as Record<string, string>[]).map((r) => r[column]).sort();
  };

  const TABLES = [
    ['student_private_notes', 'profile_id'],
    ['student_feature_access', 'student_id'],
    ['user_preferences', 'profile_id'],
  ] as const;

  it.each(TABLES)('teacher A reads only A1 in %s', async (table, column) => {
    expect(await owners(fx.teacherA.client, table, column)).toEqual([a1]);
  });

  it.each(TABLES)('teacher B reads only B1 in %s', async (table, column) => {
    expect(await owners(fx.teacherB.client, table, column)).toEqual([b1]);
  });

  it.each(TABLES)('an admin reads both in %s', async (table, column) => {
    expect(await owners(admin.client, table, column)).toEqual([a1, b1].sort());
  });

  it('a student reads their own features and preferences, not their private note', async () => {
    const c = fx.studentA1.client;
    expect(await owners(c, 'student_feature_access', 'student_id')).toEqual([a1]);
    expect(await owners(c, 'user_preferences', 'profile_id')).toEqual([a1]);
    expect(await owners(c, 'student_private_notes', 'profile_id')).toEqual([]);
  });

  it("teacher A cannot turn a feature on for B's student", async () => {
    const { error } = await fx.teacherA.client
      .from('student_feature_access')
      .insert({ student_id: b1, feature_key: `${FEATURE}-forged` });
    expect(error).not.toBeNull();
  });

  it("teacher A cannot remove B's student's feature", async () => {
    const { data } = await fx.teacherA.client
      .from('student_feature_access')
      .delete()
      .eq('student_id', b1)
      .eq('feature_key', FEATURE)
      .select('student_id');
    expect(data ?? []).toHaveLength(0);
    expect(await owners(fx.service, 'student_feature_access', 'student_id')).toEqual(
      [a1, b1].sort()
    );
  });

  it('teacher A turns a feature on and off for their own student', async () => {
    const key = `${FEATURE}-own`;
    const { error } = await fx.teacherA.client
      .from('student_feature_access')
      .insert({ student_id: a1, feature_key: key });
    expect(error).toBeNull();
    const { data } = await fx.teacherA.client
      .from('student_feature_access')
      .delete()
      .eq('student_id', a1)
      .eq('feature_key', key)
      .select('student_id');
    expect(data).toHaveLength(1);
  });
});
