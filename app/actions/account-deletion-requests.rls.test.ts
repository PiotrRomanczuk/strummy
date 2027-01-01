/**
 * The admin's list of account-deletion requests and "carry out" — the real
 * action and read under real sessions (`actAs`) on the dev stack
 * (OpenProject #1882, PR 2). The mocked unit tests cannot show that the
 * service-role call really anonymises, that the 30-day term is enforced by
 * the database, or that a teacher's and a student's session read nothing.
 *
 * Fixture: two admins, two teachers and a student from createRlsUser (made
 * real, not demo, so the demo block and the demo-profile filter stay out of
 * the way), plus throwaway people with their own requests: a student
 * back-dated 31 days, one 5 days old (both taught by the teacher, through
 * teacher_student_links), a student who is also a parent and a teacher, both
 * 31 days old, and a student who withdraws and asks again. Cleanup deletes
 * exactly these by id, also when a test fails: the links, auth accounts (gone
 * already for the anonymised one), the stored outcome rows (the profile
 * reference is `on delete restrict`, so they go first) and the profile rows,
 * the anonymised one included (it has no account left to cascade from). Only
 * the service role may delete an anonymised profile (migration
 * 20261223200000); nothing is left behind, which is checked.
 *
 * @see app/actions/account-deletion-requests.ts
 * @see lib/services/account-deletion-requests.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient } from '@supabase/supabase-js';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  signInAs,
} from '@/lib/testing/rls';
import { readDeletionRequests } from '@/lib/services/account-deletion-requests';
import { cancelAccountDeletion, requestAccountDeletion } from './account';
import { carryOutDeletionRequest, updateDeletionChecklist } from './account-deletion-requests';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

describeIfRls('account-deletion requests — only an admin reads and carries them out', () => {
  let service: ReturnType<typeof createServiceClient>;
  const tag = `del-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const users: Login[] = [];
  const linkIds: string[] = [];
  let admin: Login;
  let admin2: Login;
  let teacher: Login;
  let otherTeacher: Login;
  let student: Login;
  let due: Login;
  let early: Login;
  let parentStudent: Login;
  let teacherRequest: Login;
  let requester: Login;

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
    admin2 = await make('admin', 'admin2');
    teacher = await make('teacher', 'teacher');
    otherTeacher = await make('teacher', 'teacher2');
    student = await make('student', 'student');
    due = await make('student', 'due', { deletion_requested_at: daysAgo(31) });
    early = await make('student', 'early', { deletion_requested_at: daysAgo(5) });
    parentStudent = await make('student', 'parent', {
      is_parent: true,
      deletion_requested_at: daysAgo(31),
    });
    teacherRequest = await make('teacher', 'treq', { deletion_requested_at: daysAgo(31) });
    requester = await make('student', 'again');
    const { data: links, error } = await service
      .from('teacher_student_links')
      .insert([due, early].map((s) => ({ teacher_id: teacher.id, student_id: s.id })))
      .select('id');
    if (error) throw new Error(`links: ${error.message}`);
    linkIds.push(...(links ?? []).map((l) => l.id as string));
  }, 120_000);

  afterAll(async () => {
    const failures: string[] = [];
    if (!service) return;
    if (linkIds.length > 0) {
      const { error } = await service.from('teacher_student_links').delete().in('id', linkIds);
      if (error) failures.push(`links: ${error.message}`);
    }
    for (const user of users) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      // The anonymised student's account was deleted by anonymize_account.
      if (error && !/not.?found/i.test(error.message)) failures.push(`auth: ${error.message}`);
    }
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      const outcomes = await service
        .from('account_deletion_outcomes')
        .delete()
        .in('profile_id', ids);
      if (outcomes.error) failures.push(`account_deletion_outcomes: ${outcomes.error.message}`);
      const { error } = await service.from('profiles').delete().in('id', ids);
      if (error) failures.push(`profiles: ${error.message}`);
      const { data: left } = await service.from('profiles').select('id').in('id', ids);
      if ((left ?? []).length > 0) failures.push('profiles: rows left');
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
    for (const who of [teacher, otherTeacher, student]) {
      await actAs(who);
      await expect(carryOutDeletionRequest({ profileId: due.id })).resolves.toEqual({
        error: 'forbidden',
      });
      await expect(readDeletionRequests()).resolves.toEqual({ error: 'Forbidden' });
    }
    // Their own sessions: a teacher reads the profile row (with its request
    // date) of their OWN students only, as profiles_select_staff_own_students
    // allows; a teacher of other students and a student read none of them.
    const withRequest = async (who: Login) => {
      const client = await signInAs(who.email, who.password);
      const { data, error } = await client
        .from('profiles')
        .select('id')
        .in('id', [due.id, early.id, parentStudent.id])
        .not('deletion_requested_at', 'is', null);
      expect(error).toBeNull();
      return (data ?? []).map((r) => r.id).sort();
    };
    expect(await withRequest(teacher)).toEqual([due.id, early.id].sort());
    expect(await withRequest(otherTeacher)).toEqual([]);
    expect(await withRequest(student)).toEqual([]);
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
        outcome: {
          profileId: due.id,
          lessonsCancelled: 0,
          externalCopies: { calendarEventIds: [] },
          checkedItems: [],
          finishedAt: null,
        },
      },
    });
    // The record was written with the anonymisation, with the admin's profile id.
    const { data: stored, error: storedError } = await service
      .from('account_deletion_outcomes')
      .select('*')
      .eq('profile_id', due.id)
      .single();
    expect(storedError).toBeNull();
    expect(stored).toMatchObject({ carried_out_by: admin.id, lessons_cancelled: 0 });
    const after = await profileOf(due.id);
    expect(after.email).toBe(`deleted-${due.id}@anonymized.invalid`);
    expect(after.full_name).toBe('Usunięty użytkownik');
    expect(after.user_id).toBeNull();
    expect(after.deleted_at).not.toBeNull();
    const { data: account } = await service.auth.admin.getUserById(due.userId);
    expect(account?.user ?? null).toBeNull();

    // A repeat (e.g. after a lost response) returns the stored checklist.
    await expect(carryOutDeletionRequest({ profileId: due.id })).resolves.toMatchObject({
      result: {
        status: 'already_anonymized',
        outcome: { profileId: due.id, externalCopies: { calendarEventIds: [] } },
      },
    });
    const read = await readDeletionRequests();
    if (!('list' in read) || !read.list) throw new Error('no list');
    expect(read.list.requests.find((r) => r.profileId === due.id)).toMatchObject({
      state: 'done',
      email: null,
      outcome: { profileId: due.id, carriedOutByName: `RLS admin admin-${tag}` },
    });
  });

  it('the database refuses a parent and a teacher through the action', async () => {
    await actAs(admin);
    const before = await profileOf(parentStudent.id);
    await expect(carryOutDeletionRequest({ profileId: parentStudent.id })).resolves.toEqual({
      error: 'is_parent',
    });
    await expect(carryOutDeletionRequest({ profileId: teacherRequest.id })).resolves.toEqual({
      error: 'teacher_or_admin',
    });
    expect(await profileOf(parentStudent.id)).toEqual(before);
    const { data } = await service
      .from('account_deletion_outcomes')
      .select('id')
      .in('profile_id', [parentStudent.id, teacherRequest.id]);
    expect(data).toEqual([]);
  });

  it("the admin's own session cannot call the recording function directly", async () => {
    const client = await signInAs(admin.email, admin.password);
    const { error } = await client.rpc('carry_out_account_deletion', {
      p_profile_id: early.id,
      p_admin_id: admin.id,
    });
    expect(error?.code).toBe('42501');
  });

  it('anonymous, a teacher and a student can neither read nor write the outcomes', async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('no env');
    const anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const sessions = [
      anon,
      await signInAs(teacher.email, teacher.password),
      await signInAs(otherTeacher.email, otherTeacher.password),
      await signInAs(student.email, student.password),
    ];
    const before = (
      await service.from('account_deletion_outcomes').select('*').eq('profile_id', due.id).single()
    ).data;
    for (const client of sessions) {
      const table = () => client.from('account_deletion_outcomes');
      const read = await table().select('id').eq('profile_id', due.id);
      expect(read.data ?? []).toEqual([]);
      const update = await table()
        .update({ checked_items: ['emails'] })
        .eq('profile_id', due.id)
        .select('id');
      expect(update.data ?? []).toEqual([]);
      const insert = await table().insert({ profile_id: student.id }).select('id');
      expect(insert.error).not.toBeNull();
      const del = await table().delete().eq('profile_id', due.id).select('id');
      expect(del.data ?? []).toEqual([]);
    }
    for (const who of [teacher, student]) {
      await actAs(who);
      await expect(
        updateDeletionChecklist({ profileId: due.id, change: { kind: 'finish' } })
      ).resolves.toEqual({ error: 'forbidden' });
    }
    const after = (
      await service.from('account_deletion_outcomes').select('*').eq('profile_id', due.id).single()
    ).data;
    expect(after).toEqual(before);
  });

  it('another admin reads the record, ticks and finishes it; nobody but the service deletes it', async () => {
    await actAs(admin2);
    const emails = { kind: 'tick', key: 'emails', isChecked: true } as const;
    await expect(
      updateDeletionChecklist({ profileId: due.id, change: { kind: 'finish' } })
    ).resolves.toEqual({ error: 'not_complete' });
    await expect(
      updateDeletionChecklist({ profileId: due.id, change: emails })
    ).resolves.toMatchObject({ outcome: { checkedItems: ['emails'], finishedAt: null } });
    const finished = await updateDeletionChecklist({
      profileId: due.id,
      change: { kind: 'finish' },
    });
    expect(finished).toMatchObject({ outcome: { checkedItems: ['emails'] } });
    if (!('outcome' in finished)) throw new Error('not finished');
    expect(finished.outcome.finishedAt).not.toBeNull();
    // A finished checklist is not changed again.
    await expect(
      updateDeletionChecklist({ profileId: due.id, change: { ...emails, isChecked: false } })
    ).resolves.toEqual({ error: 'not_found' });

    const client = await signInAs(admin2.email, admin2.password);
    const { data: row } = await client
      .from('account_deletion_outcomes')
      .select('carried_out_by, external_copies, finished_at')
      .eq('profile_id', due.id)
      .single();
    expect(row).toMatchObject({ carried_out_by: admin.id, external_copies: {} });
    // Only the granted columns: the "carried out by" cannot be rewritten.
    const rewrite = await client
      .from('account_deletion_outcomes')
      .update({ carried_out_by: admin2.id })
      .eq('profile_id', due.id);
    expect(rewrite.error?.code).toBe('42501');
    const del = await client.from('account_deletion_outcomes').delete().eq('profile_id', due.id);
    expect(del.error?.code).toBe('42501');
  });

  it('a request withdrawn and made again starts the 30-day term again', async () => {
    await actAs(requester);
    await expect(requestAccountDeletion()).resolves.toMatchObject({ success: true });
    // As if the first request were 31 days old.
    await service
      .from('profiles')
      .update({ deletion_requested_at: daysAgo(31) })
      .eq('id', requester.id);
    await expect(cancelAccountDeletion()).resolves.toMatchObject({ success: true });
    expect((await profileOf(requester.id)).deletion_requested_at).toBeNull();
    await expect(requestAccountDeletion()).resolves.toMatchObject({ success: true });
    const again = (await profileOf(requester.id)).deletion_requested_at as string;
    expect(Date.now() - new Date(again).getTime()).toBeLessThan(60_000);

    await actAs(admin);
    await expect(carryOutDeletionRequest({ profileId: requester.id })).resolves.toEqual({
      error: 'grace_period_not_over',
    });
    const read = await readDeletionRequests();
    if (!('list' in read) || !read.list) throw new Error('no list');
    expect(read.list.requests.find((r) => r.profileId === requester.id)).toMatchObject({
      state: 'waiting',
      daysLeft: 30,
    });
  });
});
