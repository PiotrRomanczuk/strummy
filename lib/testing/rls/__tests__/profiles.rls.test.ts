/**
 * Who changes a profile, on the real database:
 *   - a non-admin cannot flip another profile's role flags (UPDATE denied)
 *   - a user edits the display and contact fields of their own row, no other
 *     column and no other row
 * that a new account's name is on its profile,
 * and that a deactivated student stays visible to their teacher and an admin.
 * Everything else about who reads whom: profiles-staff-read.rls.test.ts.
 *
 * Auto-skips unless an RLS test DB is configured (see lib/testing/rls/env.ts).
 */

import {
  describeIfRls,
  createServiceClient,
  createSignedInRlsUser,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  type RlsRole,
  type SeededUser,
} from '../index';

describeIfRls('profiles RLS — deactivated students + self-edit', () => {
  const service = createServiceClient();
  const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  // Auth uids for teardown — auth.admin.deleteUser takes the AUTH uid.
  const authUids: string[] = [];

  let admin: SeededUser;
  let teacher: SeededUser;
  let unrelatedTeacher: SeededUser;
  let activeStudent: SeededUser;
  let deactivatedStudent: SeededUser;
  let otherTeachersStudent: SeededUser;

  // Seeds THROUGH the real handle_new_user trigger (shared helper) — the
  // returned `.id` is the PROFILE id, which may differ from the auth uid.
  const make = async (
    role: RlsRole,
    label: string,
    overrides: Record<string, unknown> = {}
  ): Promise<SeededUser> => {
    const user = await createSignedInRlsUser(service, role, `${label}-${tag}`, {
      is_active: true,
      ...overrides,
    });
    authUids.push(user.userId);
    return user;
  };

  beforeAll(async () => {
    admin = await make('admin', 'a');
    teacher = await make('teacher', 't');
    unrelatedTeacher = await make('teacher', 'unrelated');
    activeStudent = await make('student', 'active');
    deactivatedStudent = await make('student', 'inactive', {
      is_active: false,
      deleted_at: new Date().toISOString(),
    });
    otherTeachersStudent = await make('student', 'other-roster');
    // Link both of the first teacher's students via lessons (teacher
    // visibility path), and the third student to the UNRELATED teacher only.
    const { error } = await service.from('lessons').insert([
      {
        teacher_id: teacher.id,
        student_id: activeStudent.id,
        scheduled_at: new Date().toISOString(),
      },
      {
        teacher_id: teacher.id,
        student_id: deactivatedStudent.id,
        scheduled_at: new Date().toISOString(),
      },
      {
        teacher_id: unrelatedTeacher.id,
        student_id: otherTeachersStudent.id,
        scheduled_at: new Date().toISOString(),
      },
    ]);
    if (error) throw new Error(`seed lessons failed: ${error.message}`);
  }, 30_000);

  afterAll(async () => {
    const failures: string[] = [];
    for (const uid of authUids) {
      const { error } = await service.auth.admin.deleteUser(uid);
      if (error) failures.push(`deleteUser ${uid}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  // profiles_select_staff (20261223150000): a teacher reads the students they
  // are linked to, deactivated ones included, and nobody else's. The full
  // matrix is in profiles-staff-read.rls.test.ts.
  it('teacher CAN see their own deactivated student', async () => {
    const { data } = await teacher.client
      .from('profiles')
      .select('id')
      .eq('id', deactivatedStudent.id)
      .maybeSingle();
    expect(data?.id).toBe(deactivatedStudent.id);
  });

  it('admin sees ALL profiles including the deactivated student', async () => {
    const { data } = await admin.client
      .from('profiles')
      .select('id')
      .in('id', [activeStudent.id, deactivatedStudent.id]);
    const seen = new Set((data ?? []).map((r) => r.id));
    expect(seen.has(activeStudent.id)).toBe(true);
    expect(seen.has(deactivatedStudent.id)).toBe(true);
  });

  // handle_new_user (20261223170000) writes the profile of a new account.
  it.each([
    ['first and last name', { first_name: 'Łucja', last_name: 'Nowak' }, 'Łucja Nowak'],
    ['a first name only', { first_name: 'Łucja' }, 'Łucja'],
    [
      'a full name as well',
      { first_name: 'Łucja', last_name: 'Nowak', full_name: 'Łucja Maria Nowak' },
      'Łucja Maria Nowak',
    ],
    ['no name', {}, null],
  ])('a new account with %s gets its full_name from it', async (_what, names, expected) => {
    const { data, error } = await service.auth.admin.createUser({
      email: `rls-name-${authUids.length}-${tag}@${RLS_EMAIL_DOMAIN}`,
      password: RLS_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: { ...rlsUserMetadata(), ...names },
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    authUids.push(data.user.id);

    const profile = await service
      .from('profiles')
      .select('full_name, first_name, last_name')
      .eq('user_id', data.user.id);
    expect(profile.data).toEqual([
      { first_name: null, last_name: null, ...names, full_name: expected },
    ]);
  });

  it('non-admin CANNOT flip another profile role flags (UPDATE denied by RLS)', async () => {
    await teacher.client.from('profiles').update({ is_admin: true }).eq('id', activeStudent.id);
    const { data } = await service
      .from('profiles')
      .select('is_admin')
      .eq('id', activeStudent.id)
      .single();
    expect(data?.is_admin).toBe(false);
  });

  it('a user can self-edit full_name/phone/avatar_url on their own row', async () => {
    const { error } = await activeStudent.client
      .from('profiles')
      .update({ full_name: 'Renamed Self', phone: '+1 555 000 1111' })
      .eq('id', activeStudent.id);
    expect(error).toBeNull();
    const { data } = await service
      .from('profiles')
      .select('full_name')
      .eq('id', activeStudent.id)
      .single();
    expect(data?.full_name).toBe('Renamed Self');
  });

  it('a user CANNOT self-edit another profile (self-only RLS)', async () => {
    await activeStudent.client
      .from('profiles')
      .update({ full_name: 'Hacked' })
      .eq('id', teacher.id);
    const { data } = await service
      .from('profiles')
      .select('full_name')
      .eq('id', teacher.id)
      .single();
    expect(data?.full_name).not.toBe('Hacked');
  });

  // profiles_guard_self_update (20261115120000): a non-admin may change only
  // display/contact fields on their own row. Before it, `profiles_update_own`
  // limited the row and not the columns, so `{ is_admin: true }` on your own
  // row made you an admin.
  describe('self-update column guard (profiles_guard_self_update)', () => {
    const readProfile = async (id: string) => {
      const { data } = await service.from('profiles').select('*').eq('id', id).single();
      return data as Record<string, unknown>;
    };

    it('a user CANNOT make themselves admin on their own row (42501, value unchanged)', async () => {
      const { error } = await activeStudent.client
        .from('profiles')
        .update({ is_admin: true })
        .eq('id', activeStudent.id);
      expect(error?.code).toBe('42501');
      expect((await readProfile(activeStudent.id)).is_admin).toBe(false);
    });

    it.each([
      ['is_teacher', true],
      ['is_development', false],
      ['is_active', false],
      ['lesson_rate', 1],
      ['student_status', 'active'],
      ['onboarding_completed', true],
      ['deleted_at', '2026-01-01T00:00:00.000Z'],
      ['email', 'taken-over@example.com'],
    ])('a user CANNOT change their own %s', async (column, value) => {
      const before = await readProfile(activeStudent.id);
      const { error } = await activeStudent.client
        .from('profiles')
        .update({ [column]: value })
        .eq('id', activeStudent.id);
      expect(error?.code).toBe('42501');
      expect((await readProfile(activeStudent.id))[column]).toEqual(before[column]);
    });

    it('a user CANNOT attach themselves to another profile as parent_id', async () => {
      const { error } = await activeStudent.client
        .from('profiles')
        .update({ parent_id: teacher.id })
        .eq('id', activeStudent.id);
      expect(error?.code).toBe('42501');
      expect((await readProfile(activeStudent.id)).parent_id).toBeNull();
    });

    it('a mixed update is rejected whole: the allowed field is not applied either', async () => {
      const before = await readProfile(activeStudent.id);
      const { error } = await activeStudent.client
        .from('profiles')
        .update({ full_name: 'Smuggler', is_admin: true })
        .eq('id', activeStudent.id);
      expect(error?.code).toBe('42501');
      const after = await readProfile(activeStudent.id);
      expect(after.full_name).toBe(before.full_name);
      expect(after.is_admin).toBe(false);
    });

    it('a user can still edit every allowed field on their own row', async () => {
      const { error } = await activeStudent.client
        .from('profiles')
        .update({
          first_name: 'Own',
          last_name: 'Edit',
          full_name: 'Own Edit',
          phone: '+48 555 000 222',
          avatar_url: 'https://example.com/a.png',
          locale: 'pl',
        })
        .eq('id', activeStudent.id);
      expect(error).toBeNull();
      expect(await readProfile(activeStudent.id)).toMatchObject({
        first_name: 'Own',
        last_name: 'Edit',
        full_name: 'Own Edit',
        phone: '+48 555 000 222',
        avatar_url: 'https://example.com/a.png',
        locale: 'pl',
        is_admin: false,
      });
    });

    it('an admin CAN change another profile role flags and rate through the user client', async () => {
      const target = await make('student', 'promote-target');
      const { data, error } = await admin.client
        .from('profiles')
        .update({ is_admin: true, lesson_rate: 120 })
        .eq('id', target.id)
        .select('id');
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
      expect(await readProfile(target.id)).toMatchObject({ is_admin: true, lesson_rate: 120 });
    });

    it('a teacher updating ANOTHER profile still matches 0 rows (row policy, not the trigger)', async () => {
      const { data, error } = await teacher.client
        .from('profiles')
        .update({ full_name: 'Not Yours' })
        .eq('id', otherTeachersStudent.id)
        .select('id');
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });

    it('service_role (onboarding, lockout, Cal.com intake) is not restricted', async () => {
      const { error } = await service
        .from('profiles')
        .update({ onboarding_completed: true, is_parent: true })
        .eq('id', otherTeachersStudent.id);
      expect(error).toBeNull();
      expect(await readProfile(otherTeachersStudent.id)).toMatchObject({
        onboarding_completed: true,
        is_parent: true,
      });
    });
  });
});
