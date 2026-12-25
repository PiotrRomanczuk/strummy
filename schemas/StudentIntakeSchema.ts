import { z } from 'zod';

/**
 * Student intake fields — backs the full "Add student" form
 * (Identity / Contact / Schedule / Billing). Only `fullName` + `skillLevel`
 * are required; everything else is optional teacher-captured metadata.
 *
 * Canonical option lists live here so the form, the API schema, and the DB
 * CHECK constraints (20260723120200_profiles_student_fields.sql) stay in sync.
 */

export const SKILL_LEVELS = ['beginner', 'novice', 'intermediate', 'advanced'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const BILLING_CYCLES = ['per_lesson', 'weekly', 'monthly'] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];

/** ISO 8601 weekday numbers — 1 = Monday … 7 = Sunday (profiles.lesson_day_of_week). */
export const LESSON_DAY_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;
export type LessonDayNumber = (typeof LESSON_DAY_NUMBERS)[number];

export const LESSON_DAY_LABELS: Record<LessonDayNumber, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
  7: 'Sunday',
};

export const LESSON_DURATIONS = [30, 45, 60] as const;

export const INSTRUMENTS = ['Guitar', 'Bass', 'Ukulele', 'Piano'] as const;

export const AVATAR_COLORS = [
  '#c89523',
  '#b84a3a',
  '#3a7d3a',
  '#3a5a7d',
  '#6d4fa0',
  '#c17a3a',
] as const;

export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  per_lesson: 'Per lesson',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

/** Short suffix for the preview rate line, e.g. "$65/mo". */
export const BILLING_CYCLE_SUFFIX: Record<BillingCycle, string> = {
  per_lesson: '/lesson',
  weekly: '/wk',
  monthly: '/mo',
};

/** zł per lesson; the form checks the same limit the API applies. */
export const MAX_LESSON_RATE = 100_000;

/**
 * An address as the API checks it (`inviteEmail` of POST /api/users,
 * `parentEmail` below). The form uses the same rule, so it never lets through
 * what the API then refuses without saying which field is wrong.
 */
export const IntakeEmailSchema = z.string().trim().toLowerCase().email();

const optionalTrimmed = (max: number) => z.string().trim().max(max).nullable().optional();

/**
 * The optional student metadata fields, in the camelCase shape the client
 * form submits. Spread into the create/update user schemas at the API boundary.
 */
export const StudentIntakeFieldsSchema = z.object({
  instrument: optionalTrimmed(80),
  skillLevel: z.enum(SKILL_LEVELS).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD')
    .optional()
    .or(z.literal(''))
    .or(z.null()),
  avatarColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Avatar color must be a hex value')
    .optional()
    .or(z.literal(''))
    .or(z.null()),
  parentName: optionalTrimmed(200),
  parentEmail: z.string().email('Invalid parent email').optional().or(z.literal('')).or(z.null()),
  lessonDayOfWeek: z.number().int().min(1).max(7).nullable().optional(),
  lessonTimeLocal: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Lesson time must be HH:MM')
    .optional()
    .or(z.literal(''))
    .or(z.null()),
  lessonDurationMinutes: z.number().int().positive().max(600).optional(),
  lessonRate: z.number().nonnegative().max(MAX_LESSON_RATE).nullable().optional(),
  billingCycle: z.enum(BILLING_CYCLES).optional(),
});

export type StudentIntakeFields = z.infer<typeof StudentIntakeFieldsSchema>;

/**
 * Maps validated camelCase intake fields to the snake_case profiles columns.
 * Only defined, non-empty values are emitted so a partial update never
 * clobbers existing data. An explicit `null` is the one way to clear a field
 * (the edit form sends it for a field that was filled and has been emptied).
 * The "Goals / notes" textarea maps to `notes`; there the clear signal is an
 * empty string, because trg_profiles_move_private_notes ignores null and
 * deletes the private note on an empty value.
 */
export function toProfileColumns(
  fields: StudentIntakeFields & { goals?: string | null }
): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  const put = (key: string, value: string | number | null | undefined) => {
    if (value === undefined) return;
    if (value === null) {
      out[key] = key === 'notes' ? '' : null;
      return;
    }
    if (typeof value === 'string' && value.trim() === '') return;
    out[key] = value;
  };

  put('instrument', fields.instrument);
  put('skill_level', fields.skillLevel);
  put('start_date', fields.startDate);
  put('avatar_color', fields.avatarColor);
  put('parent_name', fields.parentName);
  put('parent_email', fields.parentEmail);
  // The weekday is picked from a fixed list, never cleared: null stays "leave alone".
  put('lesson_day_of_week', fields.lessonDayOfWeek ?? undefined);
  put('lesson_time_local', fields.lessonTimeLocal);
  put('lesson_duration_minutes', fields.lessonDurationMinutes);
  put('lesson_rate', fields.lessonRate);
  put('billing_cycle', fields.billingCycle);
  put('notes', fields.goals);

  return out;
}
