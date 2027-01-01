/**
 * The profile an invite waits with, on the real database: made with the invited
 * role, not made twice, and taken back after a failed invite only while nobody
 * has claimed it.
 *
 * @see lib/services/expected-profile.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  createServiceClient,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsRunId,
  rlsUserMetadata,
} from '@/lib/testing/rls';
import { createExpectedProfile, removeExpectedProfile } from './expected-profile';

describeIfRls('the profile an invite waits with', () => {
  const service = createServiceClient();
  const token = `${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (tag: string) => `rls-expected-${tag}-${token}@${RLS_EMAIL_DOMAIN}`;
  const accountIds: string[] = [];
  const profileIds: string[] = [];

  const expectPerson = async (tag: string, role: 'student' | 'teacher' | 'admin' = 'teacher') => {
    const fullName = `RLS expected ${tag}`;
    const id = await createExpectedProfile(service, { email: address(tag), fullName, role });
    if (id) profileIds.push(id);
    return id;
  };
  const rowsAt = async (tag: string) => {
    const { data, error } = await service
      .from('profiles')
      .select(
        'id, user_id, email, invite_email, full_name, phone, is_shadow, is_student, is_teacher, is_admin'
      )
      .or(`email.eq.${address(tag)},invite_email.eq.${address(tag)}`);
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
    'is unclaimed and holds the invited role only: %s',
    async (role) => {
      const id = await expectPerson(role, role);
      expect(await rowsAt(role)).toEqual([
        {
          id,
          user_id: null,
          email: null,
          invite_email: address(role),
          full_name: `RLS expected ${role}`,
          phone: null,
          is_shadow: true,
          is_student: role === 'student',
          is_teacher: role === 'teacher',
          is_admin: role === 'admin',
        },
      ]);
    }
  );

  it('is not made for an address a profile holds already', async () => {
    const id = await expectPerson('twice', 'student');
    const before = await rowsAt('twice');
    expect(before.map((row) => row.id)).toEqual([id]);

    await expect(expectPerson('twice', 'admin')).resolves.toBeNull();
    expect(await rowsAt('twice')).toEqual(before);
  });

  it('is taken back while it waits, and stays once an account has claimed it', async () => {
    const waiting = await expectPerson('waiting');
    const claimed = await expectPerson('claimed');
    const { data, error } = await service.auth.admin.createUser({
      email: address('claimed'),
      password: RLS_TEST_PASSWORD,
      user_metadata: rlsUserMetadata(),
    });
    if (error) throw new Error(error.message);
    accountIds.push(data.user.id);
    const before = await rowsAt('claimed');
    expect(before).toMatchObject([{ id: claimed, user_id: data.user.id }]);

    await removeExpectedProfile(service, waiting);
    await removeExpectedProfile(service, claimed);

    expect(await rowsAt('waiting')).toEqual([]);
    expect(await rowsAt('claimed')).toEqual(before);
  });
});
