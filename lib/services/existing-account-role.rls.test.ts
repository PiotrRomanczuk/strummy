/**
 * Inviting an address that already has an account, on the real database: the
 * picked role is added to the ones the person has, a stored name and phone
 * stay, empty ones are filled in. An address whose account has moved to
 * another one is refused in `app/dashboard/actions.rls.test.ts`.
 *
 * @see lib/services/existing-account-role.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsRunId,
  seedRow,
} from '@/lib/testing/rls';
import { RLS_EMAIL_DOMAIN } from '@/lib/testing/rls/run-marker';
import { addRoleToExistingAccount } from './existing-account-role';
import type { ExpectedPerson } from './expected-profile';

const NO_ROLES = { is_admin: false, is_teacher: false, is_student: false, is_parent: false };
const EVERY_ROLE = { is_admin: true, is_teacher: true, is_student: true, is_parent: true };

describeIfRls('addRoleToExistingAccount', () => {
  const service = createServiceClient();
  const token = `${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  const accountIds: string[] = [];
  const profileIds: string[] = [];

  const person = async (tag: string, profile: Record<string, unknown>) => {
    const made = await createRlsUser(service, 'student', `role-${tag}-${token}`, {
      ...NO_ROLES,
      ...profile,
    });
    accountIds.push(made.userId);
    return made;
  };
  const invite = (email: string, role: ExpectedPerson['role'], typed = {}) =>
    addRoleToExistingAccount(
      service,
      { email, role, fullName: 'Typed Name', phone: '600100200', ...typed },
      'inviting-admin'
    );
  const stored = async (id: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('is_admin, is_teacher, is_student, is_parent, full_name, phone')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };

  afterAll(async () => {
    const failed: string[] = [];
    for (const id of accountIds) {
      const { error } = await service.auth.admin.deleteUser(id);
      if (error) failed.push(`account ${id}: ${error.message}`);
    }
    const { error } = await service.from('profiles').delete().in('id', profileIds);
    if (error) failed.push(`profiles: ${error.message}`);
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it.each(['student', 'teacher', 'admin'] as const)(
    'adds %s to the other roles and keeps the stored name and phone',
    async (role) => {
      const card = { full_name: 'Stored Name', phone: '111' };
      const oneOther = { ...NO_ROLES, is_parent: true, ...card };
      const everyOther = { ...EVERY_ROLE, [`is_${role}`]: false, ...card };
      const bystander = await person(`${role}-bystander`, oneOther);

      for (const profile of [oneOther, everyOther]) {
        const invited = await person(role, profile);
        // However the address is typed.
        const typed = ` ${invited.email.toUpperCase()} `;
        await expect(invite(typed, role)).resolves.toBe(invited.userId);
        expect(await stored(invited.id)).toEqual({ ...profile, [`is_${role}`]: true });
      }
      expect(await stored(bystander.id)).toEqual(oneOther);
    }
  );

  it('fills in a name and phone the person does not have', async () => {
    const invited = await person('blank', { full_name: ' ', phone: null });
    await invite(invited.email, 'teacher');
    expect(await stored(invited.id)).toMatchObject({
      is_teacher: true,
      full_name: 'Typed Name',
      phone: '600100200',
    });
  });

  it('leaves them as they are when nothing was typed', async () => {
    const invited = await person('untyped', { full_name: ' ', phone: null });
    await invite(invited.email, 'teacher', { fullName: '', phone: '' });
    expect(await stored(invited.id)).toMatchObject({
      is_teacher: true,
      full_name: ' ',
      phone: null,
    });
  });

  it('answers null for an address without an account, and changes no waiting profile', async () => {
    const waiting = `rls-role-waiting-${token}@${RLS_EMAIL_DOMAIN}`;
    const id = await seedRow(service, 'profiles', {
      email: waiting,
      invite_email: waiting,
      full_name: `RLS waiting ${token}`,
      is_shadow: true,
      is_student: true,
    });
    profileIds.push(id);
    const before = await stored(id);

    await expect(invite(waiting, 'teacher')).resolves.toBeNull();
    await expect(
      invite(`rls-role-nobody-${token}@${RLS_EMAIL_DOMAIN}`, 'teacher')
    ).resolves.toBeNull();

    expect(await stored(id)).toEqual(before);
    expect(before.is_teacher).toBe(false);
  });
});
