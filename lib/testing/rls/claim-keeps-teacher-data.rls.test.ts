/**
 * What the teacher wrote before the student joined survives the invitation.
 *
 * The account an invitation makes takes over the waiting profile in place
 * (`handle_new_user`, same profiles.id), so the lesson, the private note, the
 * level and the price stay with the student. The name on the account fills an
 * empty name and never replaces the one the teacher typed. A deactivated
 * student gets no account until they are active again.
 *
 * The student is added through POST /api/users as their teacher. The account
 * comes from an invite link of the auth server, opened with the public key;
 * only the mail that would carry it is left out.
 *
 * @see supabase/migrations/20261223170000_anonymize_account.sql (handle_new_user)
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient } from '@supabase/supabase-js';

import { POST } from '@/app/api/users/route';
import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';

import { apiRequest, readResponse } from './api-request';
import {
  actAs,
  describeIfRls,
  readRlsEnv,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const TEACHER_COLUMNS =
  'id, full_name, phone, instrument, skill_level, start_date, avatar_color, parent_name, parent_email, lesson_day_of_week, lesson_time_local, lesson_duration_minutes, lesson_rate, billing_cycle, is_student, is_teacher, is_admin, created_at';

describeIfRls('joining from an invitation keeps what the teacher wrote', () => {
  let fx: TwoTeacherFixture;
  let send: jest.SpyInstance;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const address = (label: string) => `rls-claim-${label}-${token}@${RLS_EMAIL_DOMAIN}`;
  const profileIds: string[] = [];

  const read = async (columns: string, id: string) => {
    const { data, error } = await fx.service.from('profiles').select(columns).eq('id', id).single();
    if (error) throw new Error(`read profile: ${error.message}`);
    return data as unknown as Record<string, unknown>;
  };
  const noteOf = async (id: string) => {
    const { data } = await fx.service
      .from('student_private_notes')
      .select('notes')
      .eq('profile_id', id)
      .maybeSingle();
    return data?.notes ?? null;
  };
  /** The invitation: the auth server makes the account and the link for the mail. */
  const invite = (email: string, names: Record<string, string> = {}) =>
    fx.service.auth.admin.generateLink({
      type: 'invite',
      email,
      options: { data: { ...rlsUserMetadata(), ...names } },
    });
  /** The student opens the link in their own browser and chooses a password. */
  const join = async (hashedToken: string) => {
    const env = readRlsEnv()!;
    const browser = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const opened = await browser.auth.verifyOtp({ token_hash: hashedToken, type: 'invite' });
    if (opened.error) throw new Error(`open the link: ${opened.error.message}`);
    const chosen = await browser.auth.updateUser({ password: RLS_TEST_PASSWORD });
    if (chosen.error) throw new Error(`choose a password: ${chosen.error.message}`);
    return browser;
  };
  const waiting = async (label: string, columns: Record<string, unknown> = {}) => {
    const id = await seedRow(fx.service, 'profiles', {
      full_name: `RLS claim ${label} ${token}`,
      invite_email: address(label),
      is_shadow: true,
      is_student: true,
      ...columns,
    });
    profileIds.push(id);
    return id;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the gate refuses them on writes.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    send = jest
      .spyOn(Object.getPrototypeOf(fx.service.auth.admin), 'inviteUserByEmail')
      .mockResolvedValue({ data: { user: null }, error: null });
  }, 60_000);

  afterAll(async () => {
    send?.mockRestore();
    if (!fx) return;
    const failed: string[] = [];
    // A claimed profile goes with its account; the lesson and the note go with the profile.
    const claimed = await fx.service.from('profiles').select('user_id').in('id', profileIds);
    if (claimed.error) failed.push(`claimed profiles: ${claimed.error.message}`);
    for (const { user_id } of claimed.data ?? []) {
      if (!user_id) continue;
      const { error } = await fx.service.auth.admin.deleteUser(user_id);
      if (error) failed.push(`account ${user_id}: ${error.message}`);
    }
    const { error } = await fx.service.from('profiles').delete().in('id', profileIds);
    if (error) failed.push(`profiles: ${error.message}`);
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('the profile id, card, private note, lesson and teacher stay; only the account is new', async () => {
    await actAs(fx.teacherA);
    const { status, json } = await readResponse<{ id: string }>(
      await POST(
        apiRequest('/api/users', {
          body: {
            email: '',
            full_name: `Żółć Gęślą-Jaźń ${token}`,
            inviteEmail: address('kept'),
            phone: '600 100 200',
            instrument: 'Ukulele',
            skillLevel: 'novice',
            startDate: '2026-02-28',
            avatarColor: '#3a7d3a',
            parentName: 'Łucja Śnieć',
            parentEmail: 'opiekun@example.com',
            lessonDayOfWeek: 7,
            lessonTimeLocal: '23:59',
            lessonDurationMinutes: 45,
            goals: 'Zagrać „Sto lat” na weselu',
          },
        })
      )
    );
    expect(status).toBe(201);
    profileIds.push(json.id);
    // The invitation waits for the first payment, or for the teacher to send it.
    expect(send).not.toHaveBeenCalled();
    const lessonId = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: json.id,
      title: `RLS claim lesson ${token}`,
      scheduled_at: '2030-05-06T10:00:00Z',
    });
    // The rate comes from the admin, not from the teacher's form.
    await updateRow(fx.service, 'profiles', json.id, {
      lesson_rate: 120.5,
      billing_cycle: 'per_lesson',
    });
    const before = await read(TEACHER_COLUMNS, json.id);
    expect(before).toMatchObject({ skill_level: 'novice', lesson_rate: 120.5, is_student: true });

    const { data, error } = await invite(address('kept').toUpperCase());
    expect(error).toBeNull();
    const student = await join(data.properties!.hashed_token);

    expect(await read(TEACHER_COLUMNS, json.id)).toEqual(before);
    expect(await read('user_id, email, invite_email, is_shadow', json.id)).toEqual({
      user_id: data.user?.id,
      email: address('kept'),
      invite_email: null,
      is_shadow: false,
    });
    expect(await noteOf(json.id)).toBe('Zagrać „Sto lat” na weselu');

    // The student, in their own session, finds the lesson and not the teacher's note.
    const lessons = await student.from('lessons').select('id');
    expect(lessons.data).toEqual([{ id: lessonId }]);
    const notes = await student.from('student_private_notes').select('notes');
    expect(notes.data ?? []).toEqual([]);

    // The teacher keeps them on the list.
    const links = await fx.teacherA.client
      .from('teacher_students')
      .select('student_id')
      .eq('student_id', json.id);
    expect(links.data).toEqual([{ student_id: json.id }]);
  });

  it.each([
    ["keeps the teacher's name when the account brings another", 'Ola Żak', 'Ola Żak'],
    ['takes the name of the account when the teacher typed none', null, 'Aleksandra Nowak'],
  ])('%s', async (_what, typed, expected) => {
    const label = typed ? 'named' : 'nameless';
    const id = await waiting(label, { full_name: typed });
    const { error } = await invite(address(label), {
      first_name: 'Aleksandra',
      last_name: 'Nowak',
      full_name: 'Aleksandra Nowak',
    });
    expect(error).toBeNull();
    expect(await read('full_name, first_name, last_name, is_shadow', id)).toEqual({
      full_name: expected,
      first_name: 'Aleksandra',
      last_name: 'Nowak',
      is_shadow: false,
    });
  });

  it('a deactivated student cannot be invited; once active again, they get their own profile', async () => {
    const id = await waiting('off', { is_active: false, deleted_at: new Date().toISOString() });

    const refused = await invite(address('off'));
    expect(refused.error).toMatchObject({ status: 403, message: SIGNUP_CLOSED_ERROR });
    expect(await read('user_id, is_shadow', id)).toEqual({ user_id: null, is_shadow: true });

    await updateRow(fx.service, 'profiles', id, { is_active: true, deleted_at: null });
    const { data, error } = await invite(address('off'));
    expect(error).toBeNull();
    expect(await read('user_id, is_shadow', id)).toEqual({
      user_id: data.user?.id,
      is_shadow: false,
    });
  });

  it('two students never wait for one address, whatever its letter case', async () => {
    const id = await waiting('single');
    const { error } = await fx.service.from('profiles').insert({
      full_name: `RLS claim second ${token}`,
      invite_email: ` ${address('single').toUpperCase()} `,
      is_shadow: true,
      is_student: true,
    });
    expect(error?.code).toBe('23505');
    const { data } = await fx.service
      .from('profiles')
      .select('id')
      .eq('invite_email', address('single'));
    expect(data).toEqual([{ id }]);
  });
});
