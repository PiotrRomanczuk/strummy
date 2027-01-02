/**
 * Who adds a profile and who deletes one, with a plain request on their own
 * session (policies `profiles_insert_staff` and `profiles_admin_delete`):
 *   - a teacher adds shadow students only: always a student, without an admin
 *     or teacher flag and without a sign-in account;
 *   - a student, a parent, an account without a role and a signed-out caller
 *     add nobody;
 *   - only an admin deletes. Everyone else here can read the profile they try
 *     to delete, so 0 deleted rows is the answer of the delete policy and not
 *     of a row they cannot see.
 *
 * `parent_id` on insert has its own test in profiles-staff-read.rls.test.ts.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1, one lesson each), an admin, a parent,
 * an account without a role, and two shadow students: one taught by teacher A,
 * one the parent's child. The id of every added profile is made here, before
 * the insert, so afterAll deletes the row also when a refusal did not hold.
 */

import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  type RlsRole,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('profiles — who adds one and who deletes one', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let parent: SeededUser;
  let roleless: SeededUser;
  let taughtShadowId: string;
  let childId: string;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const authUids: string[] = [];
  const profileIds: string[] = [];

  const make = async (role: RlsRole, label: string, overrides = {}) => {
    const user = await createSignedInRlsUser(
      fx.service,
      role,
      `insdel-${label}-${token}`,
      overrides
    );
    authUids.push(user.userId);
    return user;
  };

  const anonymous = () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    return createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  };

  /** The one kind of profile a teacher may add; its id is noted for the cleanup. */
  const shadowStudent = (label: string) => {
    const id = randomUUID();
    profileIds.push(id);
    return { id, full_name: `RLS insdel ${label} ${token}`, is_student: true, is_shadow: true };
  };

  /** The row as the service role sees it, null when there is no such profile. */
  const stored = async (id: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('id, user_id, is_admin, is_teacher, is_student')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`read profile ${id}: ${error.message}`);
    return data;
  };

  /** 42501 is the policy's refusal: a constraint would answer with another code. */
  const expectNotAdded = async (client: SupabaseClient, row: { id: string }) => {
    const { error } = await client.from('profiles').insert(row);
    expect(error?.code).toBe('42501');
    expect(await stored(row.id)).toBeNull();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await make('admin', 'admin');
    parent = await make('student', 'parent', { is_student: false, is_parent: true });
    roleless = await make('student', 'roleless', { is_student: false });
    taughtShadowId = await seedRow(fx.service, 'profiles', shadowStudent('taught'));
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherA.id,
      student_id: taughtShadowId,
    });
    childId = await seedRow(fx.service, 'profiles', {
      ...shadowStudent('child'),
      parent_id: parent.id,
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (profileIds.length > 0) {
      // Their links and default notification settings cascade.
      const { error } = await fx.service.from('profiles').delete().in('id', profileIds);
      if (error) failures.push(`profiles: ${error.message}`);
    }
    for (const uid of authUids) {
      const { error } = await fx.service.auth.admin.deleteUser(uid);
      if (error) failures.push(`deleteUser ${uid}: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe('adding', () => {
    it('a teacher adds a shadow student, who gets no privilege and no account', async () => {
      const row = shadowStudent('plain');
      const { error } = await fx.teacherB.client.from('profiles').insert(row);
      expect(error).toBeNull();
      expect(await stored(row.id)).toEqual({
        id: row.id,
        user_id: null,
        is_admin: false,
        is_teacher: false,
        is_student: true,
      });
    });

    // The accepted row above with one column changed, so the refusal is about that column.
    it.each([
      ['an admin', () => ({ is_admin: true })],
      ['another teacher', () => ({ is_teacher: true })],
      ['somebody who is not a student', () => ({ is_student: false })],
      ['a profile tied to a sign-in account', () => ({ user_id: roleless.userId })],
    ])('a teacher cannot add %s', async (_what, column) => {
      await expectNotAdded(fx.teacherB.client, { ...shadowStudent('refused'), ...column() });
    });

    it.each([
      ['a student', () => fx.studentA1.client],
      ['a parent', () => parent.client],
      ['an account without a role', () => roleless.client],
      ['a signed-out caller', () => anonymous()],
    ])('%s cannot add a shadow student', async (_who, client) => {
      await expectNotAdded(client(), shadowStudent('refused'));
    });
  });

  describe('deleting', () => {
    // Each case has its own target, so one regression fails one case.
    it.each([
      ['a teacher', 'their own student', () => fx.teacherA, () => fx.studentA1.id],
      ['a teacher', 'a shadow student they teach', () => fx.teacherA, () => taughtShadowId],
      ['a parent', 'their child', () => parent, () => childId],
      ['a student', 'their teacher', () => fx.studentB1, () => fx.teacherB.id],
      ['a student', 'themselves', () => fx.studentB1, () => fx.studentB1.id],
    ])('%s cannot delete %s: 0 rows, the profile stays', async (_who, _whom, caller, target) => {
      const { client } = caller();
      const id = target();
      const read = await client.from('profiles').select('id').eq('id', id);
      expect(read.data).toEqual([{ id }]);

      const { data, error } = await client.from('profiles').delete().eq('id', id).select('id');
      expect({ data, error }).toEqual({ data: [], error: null });
      expect(await stored(id)).toMatchObject({ id });
    });
  });

  it('an admin adds a profile a teacher may not add, and deletes it', async () => {
    const row = { ...shadowStudent('by-admin'), is_teacher: true };
    const added = await admin.client.from('profiles').insert(row).select('id');
    expect(added.error).toBeNull();
    expect(added.data).toEqual([{ id: row.id }]);
    expect(await stored(row.id)).toMatchObject({ is_teacher: true });

    const deleted = await admin.client.from('profiles').delete().eq('id', row.id).select('id');
    expect(deleted.error).toBeNull();
    expect(deleted.data).toEqual([{ id: row.id }]);
    expect(await stored(row.id)).toBeNull();
  });
});
