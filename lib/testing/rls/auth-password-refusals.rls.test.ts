/**
 * The forms recognise the auth server's refusals by their exact English text,
 * so a new wording after an upgrade would quietly turn them into "try again".
 * Here the real auth server says them, and each must still be recognised.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  createRlsUser,
  createServiceClient,
  describeIfRls,
  RLS_TEST_PASSWORD,
  signInAs,
} from '@/lib/testing/rls';
import { translateAuthMessage } from '@/components/auth/auth-messages.helpers';

describeIfRls('refusals of a new password by the real auth server', () => {
  const service = createServiceClient();
  let student: Awaited<ReturnType<typeof createRlsUser>>;
  let client: SupabaseClient;

  /** The message key the form would show; the raw text when it is not recognised. */
  const shownFor = async (password: string) => {
    const { error } = await client.auth.updateUser({ password });
    return error ? translateAuthMessage((key) => key, error.message) : 'saved';
  };

  beforeAll(async () => {
    student = await createRlsUser(service, 'student', 'password-refusals');
    client = await signInAs(student.email, student.password);
  }, 60_000);

  afterAll(async () => {
    if (student) await service.auth.admin.deleteUser(student.userId);
  });

  it('the password the account already has', async () => {
    expect(await shownFor(RLS_TEST_PASSWORD)).toBe('passwordSameAsOld');
  });

  it('a password over 72 bytes, where a Polish letter takes two', async () => {
    expect(await shownFor(`a1${'x'.repeat(71)}`)).toBe('passwordTooLong');
    expect(await shownFor(`a1${'ż'.repeat(36)}`)).toBe('passwordTooLong');
    expect(await shownFor(`a1${'ż'.repeat(35)}`)).toBe('saved');
  });
});
