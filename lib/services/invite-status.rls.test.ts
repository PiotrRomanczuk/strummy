/**
 * The invite path on the real dev stack: what the teacher reads at each step
 * (profiles_invite_status) and that "student joined" is queued exactly once,
 * only when the student sets a password (tr_notify_student_joined).
 *
 * Invites go out with the real inviteUserByEmail; the dev stack delivers them
 * to its Mailpit, never outside. (generateLink and createUser are no stand-in:
 * both give the account a random password, so it would hold a credential from
 * the start.) Two students: `pending` never opens the link; `joining` opens it
 * — a magic link signs them in without a password, the state the invite link
 * leaves — and then sets a password.
 *
 * @see supabase/migrations/20261206130000_invite_status_and_student_joined.sql
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  describeIfRls,
  readRlsEnv,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedExpectedInvitee,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { inviteState } from './invite-status';

type Account = { userId: string; profileId: string; email: string };

describeIfRls('invite status and the student-joined notification', () => {
  let fx: TwoTeacherFixture;
  const tag = Date.now().toString(36);
  const accounts: Account[] = [];
  const lessonIds: string[] = [];
  let pending: Account;
  let joining: Account;
  let joiningSession: SupabaseClient;

  const statusAs = async (client: SupabaseClient, id: string) => {
    const { data, error } = await client.rpc('profiles_invite_status', { p_profile_ids: [id] });
    if (error) throw new Error(error.message);
    return data as { profile_id: string; invite_sent_at: string | null; has_credential: boolean }[];
  };
  const joinedRows = async () => {
    const { data } = await fx.service
      .from('notification_queue')
      .select('recipient_profile_id, template_data')
      .eq('notification_type', 'student_joined')
      .eq('entity_id', joining.profileId);
    return data ?? [];
  };

  /** Make the auth user a student of teacher A (a lesson creates the link). */
  const asStudentOfTeacherA = async (userId: string, email: string, name: string) => {
    const { data } = await fx.service
      .from('profiles')
      .update({ is_student: true, full_name: name })
      .eq('user_id', userId)
      .select('id')
      .single();
    const account = { userId, email, profileId: (data as { id: string }).id };
    accounts.push(account);
    lessonIds.push(
      await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: account.profileId,
        title: 'RLS invite lesson',
        scheduled_at: new Date().toISOString(),
      })
    );
    return account;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const env = readRlsEnv()!;

    const invite = async (email: string, name: string) => {
      await seedExpectedInvitee(fx.service, email);
      const { data, error } = await fx.service.auth.admin.inviteUserByEmail(email, {
        data: rlsUserMetadata(),
      });
      if (error || !data.user) throw new Error(`invite ${email}: ${error?.message}`);
      return asStudentOfTeacherA(data.user.id, email, name);
    };
    pending = await invite(`rls-invite-pending-${tag}@${RLS_EMAIL_DOMAIN}`, 'RLS Pending Student');
    joining = await invite(`rls-invite-joining-${tag}@${RLS_EMAIL_DOMAIN}`, 'RLS Joining Student');

    const link = await fx.service.auth.admin.generateLink({
      type: 'magiclink',
      email: joining.email,
    });
    if (link.error) throw new Error(`magiclink: ${link.error.message}`);
    joiningSession = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const opened = await joiningSession.auth.verifyOtp({
      token_hash: link.data.properties.hashed_token,
      type: 'magiclink',
    });
    if (opened.error) throw new Error(`verifyOtp: ${opened.error.message}`);
  }, 60_000);

  afterAll(async () => {
    const profileIds = accounts.map((a) => a.profileId);
    if (profileIds.length) {
      await fx.service.from('notification_queue').delete().in('entity_id', profileIds);
    }
    if (lessonIds.length) await fx.service.from('lessons').delete().in('id', lessonIds);
    for (const account of accounts) await fx.service.auth.admin.deleteUser(account.userId);
    await fx?.cleanup();
  });

  it('shows an unopened invite as sent, to the student’s own teacher only', async () => {
    const [row] = await statusAs(fx.teacherA.client, pending.profileId);
    expect(row).toMatchObject({ profile_id: pending.profileId, has_credential: false });
    expect(inviteState(row).kind).toBe('sent');

    expect(await statusAs(fx.teacherB.client, pending.profileId)).toEqual([]);
    expect(await statusAs(fx.studentA1.client, pending.profileId)).toEqual([]);
  });

  it('queues nothing while the student is signed in without a password', async () => {
    const [row] = await statusAs(fx.teacherA.client, joining.profileId);
    expect(row.has_credential).toBe(false);
    expect(await joinedRows()).toEqual([]);
  });

  it('tells the teacher once when the student sets a password, and shows them active', async () => {
    const set = await joiningSession.auth.updateUser({ password: RLS_TEST_PASSWORD });
    if (set.error) throw new Error(set.error.message);
    // Signing in again later must not queue a second one.
    const again = await joiningSession.auth.signInWithPassword({
      email: joining.email,
      password: RLS_TEST_PASSWORD,
    });
    if (again.error) throw new Error(again.error.message);

    expect(await joinedRows()).toEqual([
      {
        recipient_profile_id: fx.teacherA.id,
        template_data: { studentName: 'RLS Joining Student', studentId: joining.profileId },
      },
    ]);
    const [row] = await statusAs(fx.teacherA.client, joining.profileId);
    expect(inviteState(row).kind).toBe('active');
  });
});
