import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { MANUAL_REASON_TEXT, type CalendarAttendee } from '@/lib/services/calendar-attendee';
import { resolveImportStudent } from '@/lib/services/calendar-import-student';
import { TablesInsert } from '@/types/database.types';
import { getCalendarEventsInRangeAdmin } from '@/lib/google';
import { eventDurationMinutes, isGuitarLesson } from '@/lib/calendar/calendar-utils';
import { logger } from '@/lib/logger';
import {
  cancelLessonsForEvents,
  followImportedLesson,
} from '@/lib/services/calendar-event-changes';

const LOOKBACK_DAYS = 14;
const LOOKAHEAD_DAYS = 30;
const IMPORTED_LESSON_COLUMNS =
  'id, status, scheduled_at, duration_minutes, updated_at, teacher_id, student_id, deleted_at';

export interface ImportEvent {
  googleEventId: string;
  title: string;
  notes?: string;
  startTime: string;
  /** Everyone on the event; resolveImportStudent picks the student. */
  attendees: CalendarAttendee[];
  /** Event length; null when it is not a plausible lesson length. */
  durationMinutes?: number | null;
  /** The event's last change: a lesson saved in Strummy after it keeps its time. */
  updatedAt?: string | null;
  manualStudentId?: string; // For manual override
}

/** `success` = a new lesson; `updated` = an imported lesson followed its moved event. */
type ImportResult = { eventId: string; success: boolean; updated?: boolean; error?: string };
type Admin = ReturnType<typeof createAdminClient>;
/** Whose calendar this is; `isAdmin` unset = not an admin (fails closed). */
type SyncTeacher = { profileId: string; email: string; isAdmin?: boolean | null };

async function importEvent(
  supabase: Admin,
  syncTeacher: SyncTeacher,
  event: ImportEvent
): Promise<ImportResult> {
  const teacher = { ...syncTeacher, isAdmin: syncTeacher.isAdmin === true };
  const eventId = event.googleEventId;
  const { data: existing } = await supabase
    .from('lessons')
    .select(IMPORTED_LESSON_COLUMNS)
    .eq('google_event_id', eventId)
    .single();
  if (existing) {
    const state = {
      startTime: event.startTime,
      durationMinutes: event.durationMinutes ?? null,
      updatedAt: event.updatedAt,
    };
    const updated = await followImportedLesson(supabase, existing, state, teacher);
    return { eventId, success: false, updated, error: 'Already imported' };
  }

  const match = await resolveImportStudent(
    supabase,
    teacher,
    event.attendees,
    event.manualStudentId
  );
  if (!match.ok) {
    logger.info('[WebhookSync] Event left for the teacher to assign', {
      eventId,
      reason: match.reason,
      error: match.error,
    });
    return { eventId, success: false, error: MANUAL_REASON_TEXT[match.reason] };
  }
  const { studentId } = match;
  const lessonData: TablesInsert<'lessons'> = {
    student_id: studentId,
    teacher_id: teacher.profileId,
    title: event.title || 'Lesson',
    notes: event.notes,
    scheduled_at: event.startTime,
    duration_minutes: event.durationMinutes ?? null,
    google_event_id: eventId,
    status: 'SCHEDULED',
  };
  const { error } = await supabase.from('lessons').insert(lessonData);
  if (error) {
    logger.error('[WebhookSync] Lesson insert failed', { eventId, error: error.message });
    return { eventId, success: false, error: error.message };
  }
  logger.info('[WebhookSync] Lesson imported', { eventId, studentId });
  return { eventId, success: true };
}

/**
 * Sync Google Calendar events into lessons using admin client.
 * Used by the webhook handler and the daily cron — no user session available.
 *
 * `teacher.profileId` is `profiles.id`, the key `lessons.teacher_id` references.
 * It is NOT the auth id that `user_integrations` is keyed by: the two differ
 * for every account created since S2, and passing the auth id here made the
 * insert fail its foreign key. `teacher.email` keeps the teacher out of the
 * attendee match.
 */
export async function syncGoogleEventsForUser(teacher: SyncTeacher, events: ImportEvent[]) {
  const supabase = createAdminClient();
  const results: ImportResult[] = [];
  for (const event of events) {
    results.push(await importEvent(supabase, teacher, event));
  }
  return { success: true, results };
}

/**
 * Fetch recent Google Calendar events and sync them as lessons.
 * Uses admin client throughout — called from the webhook handler and the daily
 * cron (no user session). `userId` is the auth id `user_integrations` is keyed by.
 * Includes a 14-day lookback so a lesson that already happened still arrives,
 * as SCHEDULED, for the teacher to confirm.
 */
export async function fetchAndSyncRecentEvents(userId: string) {
  const admin = createAdminClient();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - LOOKBACK_DAYS);
  const endDate = new Date();
  endDate.setDate(endDate.getDate() + LOOKAHEAD_DAYS);

  try {
    // Look up teacher email to exclude from attendees
    const { data: teacherProfile } = await admin
      .from('profiles')
      .select('id, email, is_admin')
      .eq('user_id', userId)
      .single();
    if (!teacherProfile) {
      logger.error('[WebhookSync] No profile for the connected Google account', { userId });
      return { success: false, error: 'Teacher profile not found' };
    }
    const teacherEmail = teacherProfile.email || '';

    const googleEvents = await getCalendarEventsInRangeAdmin(userId, startDate, endDate, {
      includeCancelled: true,
    });
    // A deleted event or cancelled occurrence carries no description, so it is
    // matched by id against lessons this teacher already imported.
    const cancelledIds = googleEvents.filter((e) => e.status === 'cancelled').map((e) => e.id);
    const cancelled = await cancelLessonsForEvents(admin, teacherProfile.id, cancelledIds);

    const lessonEvents = googleEvents.filter(
      (e) => e.status !== 'cancelled' && isGuitarLesson(e) && (e.attendees?.length ?? 0) > 0
    );
    // An all-day event has `start.date` only: no hour, so it is not a lesson.
    const guitarLessons = lessonEvents.filter((e) => Boolean(e.start?.dateTime));
    const importEvents: ImportEvent[] = guitarLessons.map((e) => ({
      googleEventId: e.id,
      title: e.summary,
      notes: e.description,
      startTime: e.start.dateTime,
      attendees: e.attendees ?? [],
      durationMinutes: eventDurationMinutes(e.start.dateTime, e.end?.dateTime),
      updatedAt: e.updated ?? null,
    }));

    const result = await syncGoogleEventsForUser(
      { profileId: teacherProfile.id, email: teacherEmail, isAdmin: teacherProfile.is_admin },
      importEvents
    );
    const imported = result.results.filter((r) => r.success).length;
    const updated = result.results.filter((r) => r.updated).length;
    const skipped = result.results.length - imported - updated;

    logger.info('[WebhookSync] Sync complete', {
      userId,
      events: googleEvents.length,
      lessons: guitarLessons.length,
      allDaySkipped: lessonEvents.length - guitarLessons.length,
      imported,
      updated,
      cancelled,
      skipped,
      window: `${LOOKBACK_DAYS}d back / ${LOOKAHEAD_DAYS}d forward`,
    });

    return { success: true, count: imported, updated, cancelled, skipped, details: result };
  } catch (error) {
    logger.error('[WebhookSync] Error syncing events:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}
