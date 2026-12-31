/**
 * Inviting a person without an account ("Invite a teacher"), on the dev stack:
 * each invite is one mail that leads to /accept-invitation, until the person
 * can sign in.
 *
 * The first invite creates the account, so a second one for the same address
 * takes the "existing account" path. It used to send nothing and still answer
 * success: a teacher whose first mail was lost could not be invited again.
 *
 * Real accounts and rows; only GoTrue's two sends are faked. The fake invite
 * makes the account the way the real one does: unconfirmed, with the metadata.
 *
 * @see app/dashboard/actions.ts (inviteUser, sendUserInvite)
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { PASSWORD_PENDING_CLEARED } from '@/lib/auth/password-pending';
import { appBaseUrl } from '@/lib/config/app-base-url';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsRunId,
  rlsUserMetadata,
  seedRow,
  updateRow,
} from '@/lib/testing/rls';

import { inviteUser } from './actions';

// The logger writes auth_events rows; a test run leaves none behind.
jest.mock('@/lib/auth/auth-event-logger', () => ({
  ...jest.requireActual('@/lib/auth/auth-event-logger'),
  logInviteSent: jest.fn(),
  logInviteFailed: jest.fn(),
}));

describeIfRls('inviteUser — every invite is a mail that leads to the password page', () => {
  let service: SupabaseClient;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let sendInvite: jest.SpyInstance;
  let sendPasswordLink: jest.SpyInstance;
  const token = `${rlsRunId()}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (label: string) => `rls-newteacher-${label}-${token}@${RLS_EMAIL_DOMAIN}`;
  const accountIds: string[] = [];
  const LANDING = `${appBaseUrl()}/accept-invitation`;

  const profileOf = async (userId: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('id, full_name, is_teacher, is_student, is_admin, is_shadow, email, invite_email')
      .eq('user_id', userId)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };
  const invite = async (label: string) => {
    const result = await inviteUser(address(label), `RLS ${label} ${token}`, 'teacher');
    if (!('userId' in result)) throw new Error(`refused: ${JSON.stringify(result)}`);
    if (!accountIds.includes(result.userId)) accountIds.push(result.userId);
    return result.userId;
  };
  /** Opens the link of the last mail in a browser of their own. */
  const openLink = async (label: string) => {
    const link = await service.auth.admin.generateLink({ type: 'invite', email: address(label) });
    if (link.error) throw new Error(`link: ${link.error.message}`);
    const env = readRlsEnv()!;
    const browser = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const opened = await browser.auth.verifyOtp({
      token_hash: link.data.properties!.hashed_token,
      type: 'invite',
    });
    if (opened.error) throw new Error(`open: ${opened.error.message}`);
    return browser;
  };

  beforeAll(async () => {
    service = createServiceClient();
    admin = await createRlsUser(service, 'admin', `newteacher-${token}`, { is_development: false });
    accountIds.push(admin.userId);
    const createAccount = service.auth.admin.createUser.bind(service.auth.admin);
    sendInvite = jest
      .spyOn(Object.getPrototypeOf(service.auth.admin), 'inviteUserByEmail')
      .mockImplementation(async (...args: unknown[]) => {
        const [email, options] = args as [string, { data: object }];
        const { data } = await service.from('profiles').select('user_id').eq('email', email);
        if (data?.[0]?.user_id) return { data: { user: { id: data[0].user_id } }, error: null };
        return createAccount({ email, user_metadata: { ...options.data, ...rlsUserMetadata() } });
      });
    sendPasswordLink = jest
      .spyOn(Object.getPrototypeOf(service.auth), 'resetPasswordForEmail')
      .mockResolvedValue({ data: {}, error: null });
    await actAs(admin);
  }, 60_000);

  beforeEach(() => {
    sendInvite.mockClear();
    sendPasswordLink.mockClear();
  });

  afterAll(async () => {
    sendInvite?.mockRestore();
    sendPasswordLink?.mockRestore();
    if (!service) return;
    // By address too: an account whose invite failed half-way returned no id.
    const { data } = await service.from('profiles').select('user_id').like('email', `%${token}%`);
    const ids = new Set([...accountIds, ...(data ?? []).map((row) => row.user_id as string)]);
    const failed: string[] = [];
    for (const id of ids) {
      if (!id) continue;
      const { error } = await service.auth.admin.deleteUser(id);
      if (error) failed.push(`${id}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('a new teacher: the role is saved and the link leads to the password page', async () => {
    const userId = await invite('new');

    expect(sendInvite.mock.calls).toEqual([
      [
        address('new'),
        {
          redirectTo: LANDING,
          data: expect.objectContaining({ invited_as_teacher: true, password_pending: true }),
        },
      ],
    ]);
    expect(await profileOf(userId)).toMatchObject({
      full_name: `RLS new ${token}`,
      email: address('new'),
      invite_email: null,
      is_shadow: false,
      is_teacher: true,
      is_student: false,
      is_admin: false,
    });
  });

  it('a student’s card that waits for the address: becomes a teacher too, and keeps the rest', async () => {
    const waiting = await seedRow(service, 'profiles', {
      full_name: `RLS card ${token}`,
      phone: '600700800',
      invite_email: address('card'),
      is_shadow: true,
      is_student: true,
    });
    const result = await inviteUser(address('card'), 'Typed Name', 'teacher', '111222333');
    if (!('userId' in result)) throw new Error(`refused: ${JSON.stringify(result)}`);
    accountIds.push(result.userId);

    expect(result.isMailSent).toBe(true);
    const { data } = await service
      .from('profiles')
      .select('id, full_name, phone, is_student, is_teacher, is_admin')
      .eq('user_id', result.userId)
      .single();
    expect(data).toEqual({
      id: waiting,
      full_name: `RLS card ${token}`,
      phone: '600700800',
      is_student: true,
      is_teacher: true,
      is_admin: false,
    });
  });

  it('invited as a student, then as a teacher before opening the mail: the mail is a teacher’s', async () => {
    const first = await inviteUser(address('twice'), `RLS twice ${token}`, 'student');
    if (!('userId' in first)) throw new Error(`refused: ${JSON.stringify(first)}`);
    accountIds.push(first.userId);
    const metadata = async () =>
      (await service.auth.admin.getUserById(first.userId)).data.user?.user_metadata;
    expect(await metadata()).not.toHaveProperty('invited_as_teacher');

    expect(await invite('twice')).toBe(first.userId);
    // The mail is filled in from what the account holds, not from the second invite.
    expect(await metadata()).toMatchObject({ invited_as_teacher: true, password_pending: true });
    expect(await profileOf(first.userId)).toMatchObject({ is_teacher: true, is_student: true });
  });

  it('a mail that could not be sent: says so and leaves no profile behind', async () => {
    sendInvite.mockResolvedValueOnce({ data: { user: null }, error: { message: 'smtp down' } });

    expect(await inviteUser(address('nomail'), `RLS nomail ${token}`, 'teacher')).toEqual({
      success: false,
      error: 'mailNotSent',
    });
    const { data } = await service
      .from('profiles')
      .select('id')
      .eq('invite_email', address('nomail'));
    expect(data).toEqual([]);
  });

  it('invited again before opening the mail: the same account gets the mail again', async () => {
    const userId = await invite('again');
    sendInvite.mockClear();

    expect(await invite('again')).toBe(userId);
    expect(sendInvite.mock.calls).toEqual([
      [address('again'), expect.objectContaining({ redirectTo: LANDING })],
    ]);
    expect(sendPasswordLink).not.toHaveBeenCalled();
    expect((await profileOf(userId)).is_teacher).toBe(true);
  });

  it('opened the link but chose no password: gets a password link; nothing once they can sign in', async () => {
    const userId = await invite('opened');
    const browser = await openLink('opened');
    sendInvite.mockClear();

    await invite('opened');
    expect(sendInvite).not.toHaveBeenCalled();
    expect(sendPasswordLink.mock.calls).toEqual([
      [address('opened'), expect.objectContaining({ redirectTo: LANDING })],
    ]);

    sendPasswordLink.mockClear();
    const set = await browser.auth.updateUser({
      password: RLS_TEST_PASSWORD,
      data: PASSWORD_PENDING_CLEARED,
    });
    expect(set.error).toBeNull();
    expect(await inviteUser(address('opened'), `RLS opened ${token}`, 'teacher')).toEqual({
      success: true,
      userId,
      isMailSent: false,
    });
    expect(sendInvite).not.toHaveBeenCalled();
    expect(sendPasswordLink).not.toHaveBeenCalled();
  });

  it('a deactivated person is not written to', async () => {
    const userId = await invite('off');
    const { id } = await profileOf(userId);
    await updateRow(service, 'profiles', id, {
      is_active: false,
      deleted_at: new Date().toISOString(),
    });
    sendInvite.mockClear();

    // Whatever the action answers here, no mail may go out.
    await inviteUser(address('off'), `RLS off ${token}`, 'teacher');
    expect(sendInvite).not.toHaveBeenCalled();
    expect(sendPasswordLink).not.toHaveBeenCalled();
  });
});
