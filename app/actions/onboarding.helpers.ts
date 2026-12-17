import { createAdminClient } from '@/lib/supabase/admin';
import type { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import type { SkillLevel, StudentJourneyData, TeacherStudioData } from '@/types/onboarding';

/**
 * `user_preferences` and `teacher_settings` are not in the generated DB types
 * yet — this narrow shape lets us upsert without reaching for `any`.
 */
type UntypedUpsertClient = {
  from: (table: string) => {
    upsert: (
      data: Record<string, unknown>,
      opts: { onConflict: string }
    ) => Promise<{ error: { message: string } | null }>;
  };
};

type SessionClient = Awaited<ReturnType<typeof createClient>>;

const toNumberOrNull = (value: string): number | null => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/**
 * Keyed by PROFILE id — `user_preferences.profile_id` is FK → profiles.id, not
 * auth.uid(). `skill_level` is intentionally absent: it is single-sourced on
 * profiles (20260727120000_skill_level_single_source).
 */
export async function saveStudentPreferences(
  profileId: string,
  student: StudentJourneyData
): Promise<void> {
  const admin = createAdminClient() as unknown as UntypedUpsertClient;
  const { error } = await admin.from('user_preferences').upsert(
    {
      profile_id: profileId,
      goals: student.goals,
      learning_style: [],
      daily_goal_minutes: student.dailyGoalMinutes,
      instrument_preference: student.guitars,
    },
    { onConflict: 'profile_id' }
  );
  // Non-fatal: the profile row is already written, so the user can proceed.
  if (error) logger.error('[onboarding] preferences upsert failed', error);
}

/**
 * Studio identity and instruments of someone who ASKED to teach. Saved now so
 * an admin who approves the request finds the studio already filled in; it
 * grants nothing by itself — `teacher_settings` is read only for teachers.
 */
export async function saveTeacherAnswers(
  profileId: string,
  teacher: TeacherStudioData
): Promise<void> {
  const admin = createAdminClient() as unknown as UntypedUpsertClient;
  const { error } = await admin.from('teacher_settings').upsert(
    {
      profile_id: profileId,
      display_name: teacher.displayName.trim() || null,
      instrument: teacher.instrument.trim() || null,
      years_experience: toNumberOrNull(teacher.yearsExperience),
      studio_name: teacher.studioName.trim() || null,
      tagline: teacher.tagline.trim() || null,
      city: teacher.city.trim() || null,
      timezone: teacher.timezone.trim() || null,
      teaches: teacher.teaches,
      default_lesson_minutes: teacher.defaultLessonMinutes,
    },
    { onConflict: 'profile_id' }
  );
  if (error) logger.error('[onboarding] teacher_settings upsert failed', error);
  if (teacher.guitars.length === 0) return;
  const { error: prefError } = await admin
    .from('user_preferences')
    .upsert(
      { profile_id: profileId, instrument_preference: teacher.guitars },
      { onConflict: 'profile_id' }
    );
  if (prefError) logger.error('[onboarding] teacher instruments upsert failed', prefError);
}

/**
 * Files the request in `teacher_leads` (the owner's existing triage list and
 * notification path) so an admin sees it. Best-effort: the answers are saved
 * either way and the account stays role-less until an admin grants the role.
 */
export async function fileTeacherRequest(
  supabase: SessionClient,
  email: string | undefined,
  teacher: TeacherStudioData
): Promise<void> {
  if (!email) return;
  const { error } = await supabase.rpc('submit_teacher_lead', {
    p_full_name: teacher.displayName.trim() || email,
    p_email: email,
    p_teaching_context: teacher.studioName.trim() || undefined,
    p_source: 'onboarding',
  });
  if (error) logger.error('[onboarding] teacher request not filed', { message: error.message });
}

/**
 * The level a teacher (or a Cal.com booking) already put on the profile wins
 * unless the student actually picked a different one: the wizard starts from
 * the stored value, so an unchanged answer writes nothing.
 */
export const skillLevelUpdate = (
  stored: string | null | undefined,
  answered: SkillLevel | undefined
): { skill_level?: SkillLevel } =>
  answered && answered !== stored ? { skill_level: answered } : {};

/** Only names the auth metadata actually carries — never blanks an existing profile name. */
export const namesFromMetadata = (
  metadata: Record<string, unknown> | undefined
): { first_name?: string; last_name?: string } => {
  const pick = (value: unknown) =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined;
  const first = pick(metadata?.first_name);
  const last = pick(metadata?.last_name);
  return { ...(first ? { first_name: first } : {}), ...(last ? { last_name: last } : {}) };
};
