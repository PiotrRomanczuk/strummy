'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { PG_INSUFFICIENT_PRIVILEGE } from '@/lib/api/pg-error-codes';
import { createLogger } from '@/lib/logger';
import { followCancellationInCalendar } from '@/app/api/lessons/handlers/delete';
import { canManageBilling, COUNTED_ABSENCE_ADMIN_ONLY } from '@/lib/access/billing-access';
import { LessonAttendanceSchema, type AttendanceOutcome } from '@/schemas/LessonAttendanceSchema';
import type { LessonSaveWarning } from '@/schemas/LessonSchema';

const log = createLogger('lesson-attendance');

type AttendanceResult =
  | { lessonId: string; warnings?: LessonSaveWarning[] }
  | { error: string; hasCollaborationEnded?: true };

const OUTCOME_VALUES = {
  held: { status: 'COMPLETED' },
  // The mark is written out: it stays on a lesson that remains cancelled.
  not_held: { status: 'CANCELLED', absence_billable: false },
  not_held_billable: { status: 'CANCELLED', absence_billable: true },
} as const;

/** Statuses a lesson can be in while it still waits for the teacher's answer. */
const UNCONFIRMED_STATUSES = ['SCHEDULED', 'IN_PROGRESS'] as const;

/** What the calendar sync needs to remove or restore the lesson's event. */
const CALENDAR_COLUMNS =
  'id, title, scheduled_at, notes, student_id, teacher_id, google_event_id, status, duration_minutes';

/**
 * Record whether a past lesson took place. One that did not is not charged,
 * unless the admin says to count it (owner decision 2026-12-06): then it takes
 * a paid lesson from the balance like a held one.
 *
 * The update is conditional on the lesson having started and still being what the
 * page showed: unconfirmed, or answered with `from` when the teacher corrects an
 * answer. A second click, or a click on a lesson that was answered or moved into
 * the future in another tab, changes nothing instead of overwriting it.
 * RLS decides whose lessons the caller may touch.
 */
export async function confirmLessonAttendance(
  lessonId: string,
  outcome: AttendanceOutcome,
  from?: AttendanceOutcome
): Promise<AttendanceResult> {
  const { user, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user) return { error: 'Unauthorized' };
  if (!isAdmin && !isTeacher) return { error: 'Only teachers and admins can confirm lessons' };

  const parsed = LessonAttendanceSchema.safeParse({ lessonId, outcome, from });
  if (!parsed.success) return { error: 'Invalid request' };
  // Neither set nor taken back: the teacher could not put the admin's answer back.
  const isCountingTouched = [parsed.data.outcome, parsed.data.from].includes('not_held_billable');
  if (isCountingTouched && !canManageBilling({ isAdmin })) {
    return { error: COUNTED_ABSENCE_ADMIN_ONLY };
  }

  const supabase = await createClient();
  const started = supabase
    .from('lessons')
    .update(OUTCOME_VALUES[parsed.data.outcome])
    .eq('id', parsed.data.lessonId)
    .lte('scheduled_at', new Date().toISOString())
    .is('deleted_at', null);
  const shown = parsed.data.from
    ? started
        .eq('status', OUTCOME_VALUES[parsed.data.from].status)
        .eq('absence_billable', parsed.data.from === 'not_held_billable')
    : started.in('status', UNCONFIRMED_STATUSES);
  const { data, error } = await shown.select(CALENDAR_COLUMNS).maybeSingle();

  // The database lets nobody change a lesson of a pair that no longer works together.
  if (error?.code === PG_INSUFFICIENT_PRIVILEGE) {
    return { error: 'The collaboration with this student has ended', hasCollaborationEnded: true };
  }
  if (error) {
    log.error('Failed to confirm lesson attendance', { error });
    return { error: 'Could not save the answer' };
  }
  if (!data) return { error: 'The lesson has changed in the meantime' };

  const previousStatus = parsed.data.from && OUTCOME_VALUES[parsed.data.from].status;
  const calendar = await followCancellationInCalendar(supabase, data, previousStatus);

  revalidatePath('/dashboard/calendar');
  revalidatePath('/dashboard/lessons');
  revalidatePath(`/dashboard/lessons/${parsed.data.lessonId}`);
  revalidatePath('/dashboard');
  const { lessonId: id } = parsed.data;
  return { lessonId: id, ...(calendar.failed && { warnings: ['calendar_not_updated' as const] }) };
}
