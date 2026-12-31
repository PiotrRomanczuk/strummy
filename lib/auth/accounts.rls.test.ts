/**
 * The accounts seam on the real dev stack: a real account is found, blocked and
 * let in again by the auth server itself. A real invitation:
 * app/dashboard/actions.invite-teacher.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'crypto';
import { createRlsUser, createServiceClient, describeIfRls, signInAs } from '@/lib/testing/rls';

import { findAccountById, readAccountRecord, setAccountBan } from './accounts';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('accounts seam — another person’s account', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let student: Login;

  beforeAll(async () => {
    student = await createRlsUser(service, 'student', `accounts-seam-${tag}`);
  }, 60_000);

  afterAll(async () => {
    if (student) await service.auth.admin.deleteUser(student.userId);
  }, 60_000);

  it('finds an account by account id, not by profile id', async () => {
    const { account, error } = await findAccountById(student.userId);
    expect(error).toBeNull();
    expect(account).toMatchObject({
      id: student.userId,
      email: student.email,
      emailVerified: true,
    });
    expect((await findAccountById(student.id)).account).toBeNull();
  });

  it('answers with the refusal for an account that does not exist', async () => {
    const { record, error } = await readAccountRecord(randomUUID());
    expect(record).toBeNull();
    expect(error).toMatchObject({ code: 'user_not_found' });
  });

  it('a banned account cannot sign in, and can again once the ban is lifted', async () => {
    await expect(setAccountBan(student.userId, true)).resolves.toEqual({ error: null });
    await expect(signInAs(student.email, student.password)).rejects.toThrow();
    await expect(setAccountBan(student.userId, false)).resolves.toEqual({ error: null });
    await expect(signInAs(student.email, student.password)).resolves.toBeDefined();
  });
});
