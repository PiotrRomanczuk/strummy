/**
 * Opening an invite link is not joining. GoTrue stores a password hash when the
 * link is verified, so only the invite's `password_pending` flag tells an
 * opened invite from a finished one: until the student chooses a password, the
 * teacher reads no credential (profiles_invite_status) and gets no "student
 * joined" (tr_notify_student_joined). An account without the flag, invited
 * before it existed, keeps the old rule.
 *
 * @see supabase/migrations/20261216213000_invite_status_password_pending.sql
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
import { PASSWORD_PENDING_CLEARED, PASSWORD_PENDING_SET } from '@/lib/auth/password-pending';

type Invitee = { userId: string; profileId: string; email: string; session: SupabaseClient };

describeIfRls('an opened invite without a chosen password', () => {
  let fx: TwoTeacherFixture;
  const tag = Date.now().toString(36);
  const userIds: string[] = [];
  const profileIds: string[] = [];
  const lessonIds: string[] = [];

  const hasCredential = async (invitee: Invitee) => {
    const { data, error } = await fx.teacherA.client.rpc('profiles_invite_status', {
      p_profile_ids: [invitee.profileId],
    });
    if (error) throw new Error(error.message);
    return (data as { has_credential: boolean }[]).map((row) => row.has_credential);
  };

  const joinedRecipients = async (invitee: Invitee) => {
    const { data, error } = await fx.service
      .from('notification_queue')
      .select('recipient_profile_id')
      .eq('notification_type', 'student_joined')
      .eq('entity_id', invitee.profileId);
    if (error) throw new Error(error.message);
    return data.map((row) => row.recipient_profile_id);
  };

  /** Invite a student of teacher A and open the link, choosing no password. */
  const openInvite = async (name: string, flag: object): Promise<Invitee> => {
    const email = `rls-invite-${name}-${tag}@${RLS_EMAIL_DOMAIN}`;
    await seedExpectedInvitee(fx.service, email);
    const link = await fx.service.auth.admin.generateLink({
      type: 'invite',
      email,
      options: { data: { ...rlsUserMetadata(), ...flag } },
    });
    if (link.error || !link.data.user) throw new Error(`invite: ${link.error?.message}`);
    const userId = link.data.user.id;
    userIds.push(userId);

    const { data: profile, error } = await fx.service
      .from('profiles')
      .update({ is_student: true, full_name: `RLS ${name}` })
      .eq('user_id', userId)
      .select('id')
      .single();
    if (error) throw new Error(`profile: ${error.message}`);
    const profileId = (profile as { id: string }).id;
    profileIds.push(profileId);
    // A lesson creates the teacher–student link.
    lessonIds.push(
      await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: profileId,
        title: 'RLS invite lesson',
        scheduled_at: new Date().toISOString(),
      })
    );

    const env = readRlsEnv()!;
    const session = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const opened = await session.auth.verifyOtp({
      token_hash: link.data.properties.hashed_token,
      type: 'invite',
    });
    if (opened.error) throw new Error(`verifyOtp: ${opened.error.message}`);
    return { userId, profileId, email, session };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (profileIds.length) {
      await fx.service.from('notification_queue').delete().in('entity_id', profileIds);
    }
    if (lessonIds.length) await fx.service.from('lessons').delete().in('id', lessonIds);
    for (const userId of userIds) await fx.service.auth.admin.deleteUser(userId);
    await fx?.cleanup();
  });

  it('is not joined until the student sets a password, then tells the teacher once', async () => {
    const invitee = await openInvite('form', PASSWORD_PENDING_SET);
    expect(await hasCredential(invitee)).toEqual([false]);
    expect(await joinedRecipients(invitee)).toEqual([]);

    // What the accept-invitation and reset-password forms send.
    const set = await invitee.session.auth.updateUser({
      password: RLS_TEST_PASSWORD,
      data: PASSWORD_PENDING_CLEARED,
    });
    expect(set.error).toBeNull();
    expect(await hasCredential(invitee)).toEqual([true]);
    expect(await joinedRecipients(invitee)).toEqual([fx.teacherA.id]);

    const again = await invitee.session.auth.signInWithPassword({
      email: invitee.email,
      password: RLS_TEST_PASSWORD,
    });
    expect(again.error).toBeNull();
    expect(await joinedRecipients(invitee)).toEqual([fx.teacherA.id]);
  });

  it('is joined when the flag is cleared in an update of its own', async () => {
    const invitee = await openInvite('separate', PASSWORD_PENDING_SET);
    const password = await invitee.session.auth.updateUser({ password: RLS_TEST_PASSWORD });
    expect(password.error).toBeNull();
    expect(await joinedRecipients(invitee)).toEqual([]);

    const cleared = await invitee.session.auth.updateUser({ data: PASSWORD_PENDING_CLEARED });
    expect(cleared.error).toBeNull();
    expect(await hasCredential(invitee)).toEqual([true]);
    expect(await joinedRecipients(invitee)).toEqual([fx.teacherA.id]);
  });

  it('keeps the old rule for an account without the flag', async () => {
    const invitee = await openInvite('unflagged', {});
    expect(await hasCredential(invitee)).toEqual([true]);
    expect(await joinedRecipients(invitee)).toEqual([fx.teacherA.id]);

    // The trigger now also fires on metadata: an unrelated change is not a join.
    await fx.service.from('notification_queue').delete().eq('entity_id', invitee.profileId);
    const renamed = await invitee.session.auth.updateUser({ data: { locale: 'pl' } });
    expect(renamed.error).toBeNull();
    expect(await joinedRecipients(invitee)).toEqual([]);
  });
});
