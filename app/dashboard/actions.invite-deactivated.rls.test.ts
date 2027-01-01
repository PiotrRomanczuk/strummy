/**
 * Inviting a deactivated person is refused: an admin activates them first
 * (owner decision, 2026-12-24). On the real database and auth server, because
 * the point is that nothing happens: no role, no line in the audit log, no
 * mail. The auth server writes the time of every mail on the account
 * (`invited_at`, `confirmation_sent_at`, `recovery_sent_at`), so an account
 * that did not change got none.
 *
 * Beside it, what must keep working: an active account gets the role, a new
 * address is invited, and the address of a deleted account is free again.
 *
 * @see lib/auth/deactivated-invitee.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';

import { carryOutDeletionRequest } from '@/app/actions/account-deletion-requests';
import { PUT } from '@/app/api/users/[id]/route';
import { isDeactivatedInvitee } from '@/lib/auth/deactivated-invitee';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
  updateRow,
} from '@/lib/testing/rls';
import { apiRequest } from '@/lib/testing/rls/api-request';
import { RLS_EMAIL_DOMAIN } from '@/lib/testing/rls/run-marker';
import { deleteUser, inviteUser } from './actions';

type Person = Awaited<ReturnType<typeof createRlsUser>>;
type AuditRow = { action: string; changes: { new?: Record<string, unknown> } };

const REFUSED = { success: false, error: 'accountDeactivated' };
const NO_ROLES = { is_admin: false, is_teacher: false, is_student: false, is_parent: false };

describeIfRls('inviting a deactivated person', () => {
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (name: string) => `rls-invite-${name}-${token}@${RLS_EMAIL_DOMAIN}`;
  const accountIds: string[] = [];
  const profileIds: string[] = [];
  const invited: string[] = [];
  let service: SupabaseClient;
  let admin: Person;

  const createPerson = async (tag: string, flags: Record<string, unknown>) => {
    const person = await createRlsUser(service, 'student', `invite-${tag}`, {
      ...NO_ROLES,
      is_development: false,
      ...flags,
    });
    accountIds.push(person.userId);
    profileIds.push(person.id);
    return person;
  };
  const profileOf = async (column: 'id' | 'email', value: string) => {
    const { data, error } = await service.from('profiles').select('*').eq(column, value).single();
    if (error) throw new Error(`profile by ${column}: ${error.message}`);
    return data;
  };
  const accountOf = async (userId: string) => {
    const { data, error } = await service.auth.admin.getUserById(userId);
    if (error) throw new Error(error.message);
    return data.user;
  };
  const auditOf = async (profileId: string): Promise<AuditRow[]> => {
    const { data, error } = await service
      .from('audit_log')
      .select('action, changes')
      .eq('entity_id', profileId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return data as AuditRow[];
  };
  /** Everything an invite could change about a person who has an account. */
  const everythingAbout = async (person: Person) => ({
    profile: await profileOf('id', person.id),
    account: await accountOf(person.userId),
    audit: await auditOf(person.id),
  });
  /** `inviteUser` logs the mail without waiting; cleanup has to find that line. */
  const inviteLogged = async (email: string) => {
    invited.push(email);
    for (let tries = 0; tries < 30; tries++) {
      const { count } = await service
        .from('auth_events')
        .select('id', { count: 'exact', head: true })
        .eq('user_email', email);
      if (count) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`no log line for the invite of ${email}`);
  };

  beforeAll(async () => {
    service = createServiceClient();
    admin = await createPerson('admin', { is_admin: true });
    await actAs(admin);
  }, 60_000);

  afterAll(async () => {
    if (!service) return;
    const failed: string[] = [];
    const outcomes = service.from('account_deletion_outcomes').delete();
    const { error: outcomeError } = await outcomes.in('profile_id', profileIds);
    if (outcomeError) failed.push(`outcomes: ${outcomeError.message}`);
    for (const id of accountIds) {
      const { error } = await service.auth.admin.deleteUser(id);
      // The account of the person whose deletion was carried out is gone already.
      if (error && !/not.?found/i.test(error.message)) failed.push(`account: ${error.message}`);
    }
    // What is left has no account: the unclaimed profiles and the anonymised one.
    const left = await service.from('profiles').delete().in('id', profileIds);
    if (left.error) failed.push(`profiles: ${left.error.message}`);
    const events = await service.from('auth_events').delete().in('user_email', invited);
    if (events.error) failed.push(`auth_events: ${events.error.message}`);
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it.each(['teacher', 'admin', 'student'] as const)(
    'refuses to invite them as %s, and nothing about them changes',
    async (role) => {
      const person = await createPerson(`off-${role}`, {});
      await deleteUser(person.id);
      const before = await everythingAbout(person);
      expect(before.profile).toMatchObject({ is_active: false, ...NO_ROLES });

      expect(await inviteUser(person.email, 'Typed Name', role, '600100200')).toEqual(REFUSED);
      // However the address is typed.
      expect(await inviteUser(person.email.toUpperCase(), 'Typed Name', role)).toEqual(REFUSED);

      expect(await everythingAbout(person)).toEqual(before);
    },
    60_000
  );

  it('refuses a deactivated person who never had an account, and makes none', async () => {
    const id = await seedRow(service, 'profiles', {
      full_name: `RLS unclaimed ${token}`,
      invite_email: address('unclaimed'),
      is_shadow: true,
      is_student: true,
    });
    profileIds.push(id);
    await deleteUser(id);
    const before = [await profileOf('id', id), await auditOf(id)];

    expect(await inviteUser(address('unclaimed'), 'Typed Name', 'teacher')).toEqual(REFUSED);
    // `invite_email` is plain text and the check normalises the address itself.
    const typed = `  ${address('unclaimed').toUpperCase()} `;
    expect(await isDeactivatedInvitee(service, typed)).toBe(true);
    expect(await isDeactivatedInvitee(service, address('nobody'))).toBe(false);

    expect([await profileOf('id', id), await auditOf(id)]).toEqual(before);
    expect(before[0]).toMatchObject({ user_id: null, is_shadow: true, is_teacher: false });
  }, 60_000);

  it('gives the role to an active account, and to the same person once activated', async () => {
    const person = await createPerson('back', { is_student: true });
    await deleteUser(person.id);
    expect(await inviteUser(person.email, 'Typed Name', 'teacher')).toEqual(REFUSED);

    const id = person.id;
    const activate = apiRequest(`/api/users/${id}`, { method: 'PUT', body: { isActive: true } });
    expect((await PUT(activate, { params: Promise.resolve({ id }) })).status).toBe(200);

    expect(await inviteUser(person.email, 'Typed Name', 'teacher')).toEqual({
      success: true,
      userId: person.userId,
      isMailSent: true,
    });
    expect(await profileOf('id', id)).toMatchObject({ is_teacher: true, is_student: true });
    const [latest] = await auditOf(id);
    expect(latest).toMatchObject({
      action: 'role_changed',
      changes: { new: { is_teacher: true } },
    });
  }, 60_000);

  it('invites an address nobody holds', async () => {
    const result = await inviteUser(address('new'), 'New Teacher', 'teacher');
    const profile = await profileOf('email', address('new'));
    accountIds.push(profile.user_id);
    await inviteLogged(address('new'));

    expect(result).toEqual({ success: true, userId: profile.user_id, isMailSent: true });
    expect(profile).toMatchObject({ is_teacher: true, is_active: true, full_name: 'New Teacher' });
    expect((await accountOf(profile.user_id)).invited_at).toBeTruthy();
  }, 60_000);

  it('treats the address of a deleted account as new and does not bring that person back', async () => {
    const gone = await createPerson('gone', { is_student: true });
    await updateRow(service, 'profiles', gone.id, {
      deletion_requested_at: '2026-01-01T00:00:00Z',
    });
    expect(await carryOutDeletionRequest({ profileId: gone.id })).toHaveProperty('result');
    const before = await profileOf('id', gone.id);

    const result = await inviteUser(gone.email, 'Someone Else', 'teacher');
    const profile = await profileOf('email', gone.email);
    accountIds.push(profile.user_id);
    await inviteLogged(gone.email);

    expect(result).toEqual({ success: true, userId: profile.user_id, isMailSent: true });
    expect(profile.id).not.toBe(gone.id);
    expect(await profileOf('id', gone.id)).toEqual(before);
    expect(before).toMatchObject({ is_active: false, is_teacher: false, user_id: null });
  }, 60_000);
});
