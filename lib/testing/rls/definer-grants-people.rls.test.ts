/**
 * Who may call the functions that link people, carry out an account deletion
 * and settle money, reached through PostgREST the way a browser would (rule 18
 * of docs/BACKEND_STANDARDS.md):
 *   - four of them are for the server alone. A signed-out caller, a student,
 *     another teacher and an admin are refused, and nothing changes. The
 *     service role then sends the same arguments and the call takes effect, so
 *     the refusals are about the caller and not about the request;
 *   - the others in this file serve signed-in people or other functions. A
 *     signed-out caller is refused each of them.
 *
 * Some of these functions also answer 42501 from a check of their own, so the
 * code alone would not show that a grant was added. The message is compared
 * too: it is Postgres's own, sent before the function runs.
 *
 * Fixture: seedTwoTeachers (A–A1, B–B1), an admin, and a student whose account
 * deletion is due. Teacher A has a held lesson that is not on the ledger yet
 * and a sale nobody has paid.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Args = Record<string, unknown>;

type ServiceCall = {
  /** Arguments with which the service role's call takes effect. */
  args: () => Args;
  /** What that call changes, read with the service role. */
  read: () => Promise<unknown>;
  /** The same once the call has taken effect. */
  done: unknown;
};

const NO_ID = '00000000-0000-0000-0000-000000000000';

const CLOSED_TO_ANON: ReadonlyArray<[string, Args]> = [
  ['child_teacher_names', { p_child_id: NO_ID }],
  ['is_theory_lesson_course_owner', { p_lesson_id: NO_ID }],
  ['may_teach_student', { p_student_id: NO_ID }],
  ['profiles_invite_status', { p_profile_ids: [NO_ID] }],
  ['profiles_signed_in', { p_profile_ids: [NO_ID] }],
  ['song_card_for_student', { p_song_id: NO_ID }],
  ['student_toggle_checklist_item', { p_assignment_id: NO_ID, p_item_id: 'x', p_done: true }],
  ['student_update_assignment_status', { p_assignment_id: NO_ID, p_new_status: 'completed' }],
  ['teacher_delete_shadow_student', { p_student_id: NO_ID }],
  ['teacher_set_shadow_invite_email', { p_student_id: NO_ID, p_email: 'rls@guitarcrm.local' }],
  ['teacher_update_student', { p_student_id: NO_ID, p_changes: {} }],
  ['theory_answer_question', { p_question_id: NO_ID, p_answer: 'x' }],
  ['theory_ask_question', { p_lesson_id: NO_ID, p_body: 'x' }],
  ['theory_complete_lesson', { p_lesson_id: NO_ID }],
  ['theory_course_granted_to', { p_course_id: NO_ID, p_profile_id: NO_ID }],
  ['theory_course_outline', { p_course_id: NO_ID }],
  ['theory_first_closed_lesson', { p_course_id: NO_ID, p_profile_id: NO_ID }],
  ['theory_lesson_is_open', { p_lesson_id: NO_ID }],
  ['theory_lesson_open_for', { p_lesson_id: NO_ID, p_profile_id: NO_ID }],
  ['theory_uncomplete_lesson', { p_lesson_id: NO_ID }],
  ['theory_unlock_next_lesson', { p_course_id: NO_ID, p_profile_id: NO_ID }],
];

/** The answer to a caller without EXECUTE on the function. */
const refusedByGrant = (fn: string) => ({
  data: null,
  error: { code: '42501', message: `permission denied for function ${fn}` },
});

describeIfRls('functions that link people and settle money — grants (rule 18)', () => {
  let fx: TwoTeacherFixture;
  let anon: SupabaseClient;
  let admin: SeededUser;
  let leaver: Omit<SeededUser, 'client'>;
  let saleId: string;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const stored = async (table: string, columns: string, match: Record<string, string>) => {
    const { data, error } = await fx.service.from(table).select(columns).match(match);
    if (error) throw new Error(`read ${table}: ${error.message}`);
    return data;
  };

  const SERVICE_ONLY: Record<string, ServiceCall> = {
    // Decides which teacher sees which student.
    ensure_teacher_student_link: {
      args: () => ({ p_teacher_id: fx.teacherB.id, p_student_id: fx.studentA1.id }),
      read: () =>
        stored('teacher_student_links', 'ended_at', {
          teacher_id: fx.teacherB.id,
          student_id: fx.studentA1.id,
        }),
      done: [{ ended_at: null }],
    },
    // Anonymises the profile and deletes the sign-in account.
    carry_out_account_deletion: {
      args: () => ({ p_profile_id: leaver.id, p_admin_id: admin.id }),
      read: () => stored('profiles', 'full_name, user_id', { id: leaver.id }),
      done: [{ full_name: 'Usunięty użytkownik', user_id: null }],
    },
    // Puts a teacher's held lessons on the ledger.
    rebuild_lesson_credit_entries: {
      args: () => ({ p_teacher_id: fx.teacherA.id }),
      read: () => stored('lesson_credit_entries', 'delta', { lesson_id: fx.lessonA.id }),
      done: [{ delta: -1 }],
    },
    // Marks a sale as paid and credits its lessons.
    settle_package_purchase: {
      args: () => ({
        p_purchase_id: saleId,
        p_method: 'cash',
        p_paid_at: new Date().toISOString(),
      }),
      read: () =>
        stored('package_purchases', 'status, lesson_credit_entries(delta)', { id: saleId }),
      done: [{ status: 'paid', lesson_credit_entries: [{ delta: 4 }] }],
    },
  };

  const SESSIONS: [string, () => SupabaseClient][] = [
    ['a signed-out caller', () => anon],
    ['a student', () => fx.studentA1.client],
    ['another teacher', () => fx.teacherB.client],
    ['an admin', () => admin.client],
  ];

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `people-admin-${token}`);
    // Asked 31 days ago; a request is due after 30.
    leaver = await createRlsUser(fx.service, 'student', `people-leaver-${token}`, {
      deletion_requested_at: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString(),
    });
    // The settings come after the held lesson, so only a rebuild puts it on the ledger.
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { status: 'COMPLETED' });
    const { error } = await fx.service
      .from('billing_settings')
      .insert({ teacher_id: fx.teacherA.id, billing_start_on: '2026-01-01' });
    if (error) throw new Error(`seed billing_settings failed: ${error.message}`);
    saleId = await seedRow(fx.service, 'package_purchases', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      description: `RLS people ${token}`,
      lesson_count: 4,
      amount_cents: 48_000,
    });
    // Each call still has something to do, so an unchanged state means something.
    for (const { read, done } of Object.values(SERVICE_ONLY)) {
      expect(await read()).not.toEqual(done);
    }
  }, 60_000);

  // The link, the settings, the sale and the ledger cascade from the fixture's accounts.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (leaver) {
      // The record of a deletion keeps its profile from being deleted, and an
      // anonymised profile has no account left to cascade from.
      const outcome = await fx.service
        .from('account_deletion_outcomes')
        .delete()
        .eq('profile_id', leaver.id);
      if (outcome.error) failures.push(`outcome: ${outcome.error.message}`);
      const account = await fx.service.auth.admin.deleteUser(leaver.userId);
      if (account.error && !/not.?found/i.test(account.error.message)) {
        failures.push(`leaver's account: ${account.error.message}`);
      }
      const profile = await fx.service.from('profiles').delete().eq('id', leaver.id);
      if (profile.error) failures.push(`leaver's profile: ${profile.error.message}`);
    }
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`admin: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  describe.each(Object.entries(SERVICE_ONLY))('%s', (fn, { args, read, done }) => {
    it.each(SESSIONS)('refuses %s, and nothing changes', async (_who, client) => {
      const before = await read();
      expect(await client().rpc(fn, args())).toMatchObject(refusedByGrant(fn));
      expect(await read()).toEqual(before);
    });

    it('serves the service role with the same arguments', async () => {
      const { error } = await fx.service.rpc(fn, args());
      expect(error).toBeNull();
      expect(await read()).toEqual(done);
    });
  });

  it.each(CLOSED_TO_ANON)('a signed-out caller cannot call %s', async (fn, args) => {
    expect(await anon.rpc(fn, args)).toMatchObject(refusedByGrant(fn));
  });
});
