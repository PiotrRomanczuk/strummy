/**
 * Who reads whose profile (migration 20261223150000, `profiles_select_staff`):
 * a teacher reads the students they teach or taught and those students'
 * parents, nobody else; an admin reads everyone; what students and parents
 * read is unchanged.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1, one lesson each) plus, for teacher A, a
 * student whose collaboration has ended, a parent for A1 and one for B1, and an
 * admin.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import { getStudentParent } from '@/lib/services/student-parent-queries';
import { createShadowStudent } from '@/lib/services/import-utils';
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedTwoTeachers,
  updateRow,
  type RlsRole,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('profiles — which profiles a teacher reads', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let formerStudent: SeededUser;
  let parentOfA1: SeededUser;
  let parentOfB1: SeededUser;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const authUids: string[] = [];
  const shadowIds: string[] = [];

  const make = async (role: RlsRole, label: string, overrides = {}) => {
    const user = await createSignedInRlsUser(
      fx.service,
      role,
      `staffread-${label}-${token}`,
      overrides
    );
    authUids.push(user.userId);
    return user;
  };

  /** Ids from `people` that `reader` gets back; a refusal is zero rows, never an error. */
  const visibleTo = async (reader: SeededUser, people: SeededUser[]) => {
    const { data, error } = await reader.client
      .from('profiles')
      .select('id')
      .in(
        'id',
        people.map((person) => person.id)
      );
    expect(error).toBeNull();
    return (data ?? []).map((row: { id: string }) => row.id).sort();
  };
  const idsOf = (...people: SeededUser[]) => people.map((person) => person.id).sort();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await make('admin', 'admin');
    formerStudent = await make('student', 'former');
    parentOfA1 = await make('student', 'parent-a', { is_student: false, is_parent: true });
    parentOfB1 = await make('student', 'parent-b', { is_student: false, is_parent: true });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parentOfA1.id });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { parent_id: parentOfB1.id });
    const { error } = await fx.service.from('teacher_student_links').insert({
      teacher_id: fx.teacherA.id,
      student_id: formerStudent.id,
      created_at: '2026-01-01T00:00:00Z',
      ended_at: '2026-06-01T00:00:00Z',
    });
    if (error) throw new Error(`ended link: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (shadowIds.length > 0) {
      const { error } = await fx.service.from('profiles').delete().in('id', shadowIds);
      if (error) failures.push(`shadows: ${error.message}`);
    }
    for (const uid of authUids) {
      const { error } = await fx.service.auth.admin.deleteUser(uid);
      if (error) failures.push(`deleteUser ${uid}: ${error.message}`);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe('a teacher reads', () => {
    it('their own student, with an active link', async () => {
      expect(await visibleTo(fx.teacherA, [fx.studentA1])).toEqual(idsOf(fx.studentA1));
    });

    it('a student whose link has ended', async () => {
      expect(await visibleTo(fx.teacherA, [formerStudent])).toEqual(idsOf(formerStudent));
      expect(await visibleTo(fx.teacherB, [formerStudent])).toEqual([]);
    });

    it("the parent of their own student, also on the student page's parent block", async () => {
      expect(await visibleTo(fx.teacherA, [parentOfA1])).toEqual(idsOf(parentOfA1));
      await actAs(fx.teacherA);
      const { linked } = await getStudentParent(fx.studentA1.id);
      expect(linked).toMatchObject({ id: parentOfA1.id, email: parentOfA1.email });
    });

    it("the student's name joined to their own lessons", async () => {
      const { data, error } = await fx.teacherA.client
        .from('lessons')
        .select('id, student:profiles!lessons_student_id_fkey(full_name)')
        .eq('teacher_id', fx.teacherA.id);
      expect(error).toBeNull();
      expect(data).toEqual([
        { id: fx.lessonA.id, student: { full_name: expect.stringContaining('RLS student a1-') } },
      ]);
    });

    it('a student they add, once the insert is done', async () => {
      const address = `rls-staffread-shadow-${token}@${RLS_EMAIL_DOMAIN}`;
      const created = await createShadowStudent(address, 'Staff', 'Read', fx.teacherA.client);
      if (created.profileId) shadowIds.push(created.profileId);
      expect(created).toEqual({ success: true, profileId: expect.any(String) });

      const { data } = await fx.teacherA.client
        .from('profiles')
        .select('email')
        .eq('id', created.profileId as string);
      expect(data).toEqual([{ email: address }]);
    });
  });

  describe('a teacher does not read', () => {
    it.each([
      ["another teacher's student", () => fx.studentB1],
      ["the parent of another teacher's student", () => parentOfB1],
      ['another teacher', () => fx.teacherB],
      ['an admin', () => admin],
    ])('%s', async (_who, person) => {
      expect(await visibleTo(fx.teacherA, [person()])).toEqual([]);
    });

    it('anyone else when listing every profile', async () => {
      const { data, error } = await fx.teacherA.client.from('profiles').select('id');
      expect(error).toBeNull();
      const ids = (data ?? []).map((row: { id: string }) => row.id).sort();
      const shadows = shadowIds.map((id) => ({ id }) as SeededUser);
      expect(ids).toEqual(idsOf(fx.teacherA, fx.studentA1, formerStudent, parentOfA1, ...shadows));
    });

    it("the parent block of another teacher's student", async () => {
      await actAs(fx.teacherA);
      expect(await getStudentParent(fx.studentB1.id)).toEqual({
        linked: null,
        suggestedName: null,
        suggestedEmail: null,
      });
    });
  });

  describe('a teacher inserting a shadow student', () => {
    const shadowRow = (label: string) => ({
      id: randomUUID(),
      email: `rls-staffread-${label}-${token}@${RLS_EMAIL_DOMAIN}`,
      full_name: `RLS staffread ${label} ${token}`,
      is_student: true,
      is_shadow: true,
    });

    it('gets the row back from the insert itself, and only there without a link', async () => {
      // What POST /api/users did before 20261223150000; code deployed then must keep working.
      const row = shadowRow('returning');
      shadowIds.push(row.id);
      const { data, error } = await fx.teacherA.client
        .from('profiles')
        .insert([row])
        .select()
        .single();
      expect(error).toBeNull();
      expect(data).toMatchObject(row);

      const shadow = { id: row.id } as SeededUser;
      expect(await visibleTo(fx.teacherB, [shadow])).toEqual([]);
      expect(await visibleTo(fx.teacherA, [shadow])).toEqual([row.id]); // through the link
      const { error: unlinkError } = await fx.service
        .from('teacher_student_links')
        .delete()
        .eq('student_id', row.id);
      expect(unlinkError).toBeNull();
      expect(await visibleTo(fx.teacherA, [shadow])).toEqual([]);
    });

    it('cannot set parent_id, which would open that profile to them', async () => {
      const row = shadowRow('parent');
      shadowIds.push(row.id);
      const refused = await fx.teacherA.client
        .from('profiles')
        .insert({ ...row, parent_id: fx.teacherB.id });
      expect(refused.error?.code).toBe('42501');
      expect(await visibleTo(fx.teacherA, [fx.teacherB])).toEqual([]);

      const { error } = await fx.teacherA.client.from('profiles').insert(row);
      expect(error).toBeNull();
    });
  });

  it("a teacher cannot update another teacher's student", async () => {
    const { data, error } = await fx.teacherA.client
      .from('profiles')
      .update({ full_name: 'Not yours' })
      .eq('id', fx.studentB1.id)
      .select('id');
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const { data: row } = await fx.service
      .from('profiles')
      .select('full_name')
      .eq('id', fx.studentB1.id)
      .single();
    expect(row?.full_name).not.toBe('Not yours');
  });

  describe('everyone else', () => {
    it('an admin reads every profile', async () => {
      const everyone = [
        admin,
        fx.teacherA,
        fx.teacherB,
        fx.studentA1,
        fx.studentB1,
        formerStudent,
        parentOfA1,
        parentOfB1,
      ];
      expect(await visibleTo(admin, everyone)).toEqual(idsOf(...everyone));
    });

    it('a student reads themselves and their teacher', async () => {
      const people = [fx.studentA1, fx.teacherA, fx.teacherB, fx.studentB1, parentOfA1];
      expect(await visibleTo(fx.studentA1, people)).toEqual(idsOf(fx.studentA1, fx.teacherA));
    });

    it('a parent reads themselves and their child', async () => {
      const people = [parentOfA1, fx.studentA1, fx.studentB1, fx.teacherB, parentOfB1];
      expect(await visibleTo(parentOfA1, people)).toEqual(idsOf(parentOfA1, fx.studentA1));
    });
  });
});
