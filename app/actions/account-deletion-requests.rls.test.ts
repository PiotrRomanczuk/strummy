/**
 * The admin's list of account-deletion requests and "carry out" — the real
 * action and read under real sessions (`actAs`) on the dev stack
 * (OpenProject #1882, PR 2). The mocked unit tests cannot show that the
 * service-role call really anonymises, that the 30-day term is enforced by
 * the database, or that a teacher's and a student's session read nothing.
 *
 * Fixture: an admin, a teacher and a student from createRlsUser (made real,
 * not demo, so the demo block and the demo-profile filter stay out of the
 * way), plus two throwaway students with their own requests: one back-dated
 * 31 days by this test, one 5 days old. Cleanup deletes exactly these by id,
 * also when a test fails: auth accounts (gone already for the anonymised one)
 * and the profile rows, the anonymised one included (it has no account left
 * to cascade from).
 *
 * @see app/actions/account-deletion-requests.ts
 * @see lib/services/account-deletion-requests.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  signInAs,
} from '@/lib/testing/rls';
import { readDeletionRequests } from '@/lib/services/account-deletion-requests';
import { carryOutDeletionRequest } from './account-deletion-requests';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

describeIfRls('account-deletion requests — only an admin reads and carries them out', () => {
  let service: ReturnType<typeof createServiceClient>;
  const tag = `del-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const users: Login[] = [];
  let admin: Login;
  let teacher: Login;
  let student: Login;
  let due: Login;
  let early: Login;

  const make = async (role: 'admin' | 'teacher' | 'student', label: string, extra = {}) => {
    const user = await createRlsUser(service, role, `${label}-${tag}`, {
      is_development: false,
      ...extra,
    });
    users.push(user);
    return user;
  };
  const profileOf = async (id: string) => {
    const { data, error } = await service.from('profiles').select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    return data;
  };

  beforeAll(async () => {
    service = createServiceClient();
    admin = await make('admin', 'admin');
    teacher = await make('teacher', 'teacher');
    student = await make('student', 'student');
    due = await make('student', 'due', { deletion_requested_at: daysAgo(31) });
    early = await make('student', 'early', { deletion_requested_at: daysAgo(5) });
  }, 90_000);

  afterAll(async () => {
    const failures: string[] = [];
    if (!service) return;
    for (const user of users) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      // The anonymised student's account was deleted by anonymize_account.
      if (error && !/not.?found/i.test(error.message)) failures.push(`auth: ${error.message}`);
    }
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      const { error } = await service.from('profiles').delete().in('id', ids);
      if (error) failures.push(`profiles: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it('anonymous, a teacher and a student can neither carry out nor read', async () => {
    const before = await profileOf(due.id);
    actAsAnonymous();
    await expect(carryOutDeletionRequest({ profileId: due.id })).resolves.toEqual({
      error: 'unauthorized',
    });
    await expect(readDeletionRequests()).resolves.toEqual({ error: 'Unauthorized' });
    for (const who of [teacher, student]) {
      await actAs(who);
      await expect(carryOutDeletionRequest({ profileId: due.id })).resolves.toEqual({
        error: 'forbidden',
      });
      await expect(readDeletionRequests()).resolves.toEqual({ error: 'Forbidden' });
    }
    // Nor does their own session see the request row.
    const teacherClient = await signInAs(teacher.email, teacher.password);
    const { data } = await teacherClient
      .from('profiles')
      .select('id')
      .in('id', [due.id, early.id])
      .not('deletion_requested_at', 'is', null);
    expect(data ?? []).toEqual([]);
    expect(await profileOf(due.id)).toEqual(before);
  });

  it('the admin sees both requests, the due one ready and the early one waiting', async () => {
    await actAs(admin);
    const read = await readDeletionRequests();
    if (!('list' in read) || !read.list) throw new Error('no list');
    const byId = new Map(read.list.requests.map((r) => [r.profileId, r]));
    expect(byId.get(due.id)).toMatchObject({ state: 'due', manualReason: null });
    expect(byId.get(early.id)).toMatchObject({ state: 'waiting', daysLeft: 25 });
    expect(byId.has(student.id)).toBe(false);
    expect(read.list.overdueCount).toBeGreaterThanOrEqual(1);
  });

  it('a request inside the term is refused and nothing changes', async () => {
    await actAs(admin);
    const before = await profileOf(early.id);
    await expect(carryOutDeletionRequest({ profileId: early.id })).resolves.toEqual({
      error: 'grace_period_not_over',
    });
    expect(await profileOf(early.id)).toEqual(before);
  });

  it('a profile with no request is refused', async () => {
    await actAs(admin);
    await expect(carryOutDeletionRequest({ profileId: student.id })).resolves.toEqual({
      error: 'no_deletion_request',
    });
  });

  it('the admin carries out the due request: the profile is anonymised, a repeat is done', async () => {
    await actAs(admin);
    const outcome = await carryOutDeletionRequest({ profileId: due.id });
    expect(outcome).toMatchObject({
      result: {
        status: 'anonymized',
        lessonsCancelled: 0,
        externalCopies: { calendarEventIds: [] },
      },
    });
    const after = await profileOf(due.id);
    expect(after.email).toBe(`deleted-${due.id}@anonymized.invalid`);
    expect(after.full_name).toBe('Usunięty użytkownik');
    expect(after.user_id).toBeNull();
    expect(after.deleted_at).not.toBeNull();
    const { data: account } = await service.auth.admin.getUserById(due.userId);
    expect(account?.user ?? null).toBeNull();

    await expect(carryOutDeletionRequest({ profileId: due.id })).resolves.toEqual({
      result: { status: 'already_anonymized' },
    });
    const read = await readDeletionRequests();
    if (!('list' in read) || !read.list) throw new Error('no list');
    expect(read.list.requests.find((r) => r.profileId === due.id)).toMatchObject({
      state: 'done',
      email: null,
    });
  });
});
