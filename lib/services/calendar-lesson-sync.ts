/**
 * Service for syncing lessons with Google Calendar
 * Handles bidirectional sync between Strummy lessons and Google Calendar events
 */

import { updateGoogleCalendarEvent, deleteGoogleCalendarEvent } from '@/lib/google';
import { logger } from '@/lib/logger';
import {
  connectedGoogleUser,
  getStudentEmail,
  type SupabaseClient,
} from './calendar-lesson-lookups';
import { createLinkedEvent, removeLinkedEvent } from './calendar-lesson-events';

export { connectedGoogleUser, hasGoogleIntegration } from './calendar-lesson-lookups';

interface LessonData {
  id: string;
  title: string;
  scheduled_at: string;
  notes?: string | null;
  student_id: string;
  teacher_id: string;
  google_event_id?: string | null;
  status?: string;
  duration_minutes?: number | null;
}

interface LessonUpdates {
  title?: string;
  scheduled_at?: string;
  duration_minutes?: number | null;
  notes?: string | null;
}

/** `failed` only when Google is connected and its calendar could not follow. */
export type CalendarSyncResult = { failed: boolean };

const SYNCED: CalendarSyncResult = { failed: false };
const FAILED: CalendarSyncResult = { failed: true };
const CANCELLED = 'CANCELLED';

/**
 * Sync a newly created lesson to Google Calendar
 * Creates a Google Calendar event and stores the event ID
 */
export async function syncLessonCreation(
  supabase: SupabaseClient,
  lessonData: LessonData
): Promise<CalendarSyncResult> {
  try {
    if (lessonData.status === CANCELLED) return SYNCED;
    const googleUser = await connectedGoogleUser(supabase, lessonData.teacher_id);
    if (!googleUser) return SYNCED; // No Google Calendar connected

    const studentEmail = await getStudentEmail(supabase, lessonData.student_id);
    if (!studentEmail) {
      logger.warn('Cannot sync lesson to Google Calendar: student has no email');
      return FAILED;
    }

    const isLinked = await createLinkedEvent(supabase, googleUser, lessonData.id, {
      title: lessonData.title,
      scheduled_at: lessonData.scheduled_at,
      notes: lessonData.notes || undefined,
      student_email: studentEmail,
      duration_minutes: lessonData.duration_minutes ?? undefined,
    });
    return isLinked ? SYNCED : FAILED;
  } catch (error) {
    // Log error but don't fail the lesson creation
    logger.error('Failed to sync lesson to Google Calendar:', error);
    return FAILED;
  }
}

async function patchEvent(
  googleUser: string,
  eventId: string,
  lessonData: LessonData,
  updates: LessonUpdates
) {
  // Start and end both come from the saved lesson. Without the length
  // Google falls back to a 60-minute event, and the calendar sync would
  // read that back as a resize of the lesson.
  const isRescheduled =
    updates.scheduled_at !== undefined || updates.duration_minutes !== undefined;
  await updateGoogleCalendarEvent(googleUser, eventId, {
    title: updates.title,
    notes: updates.notes || undefined,
    ...(isRescheduled && {
      scheduled_at: lessonData.scheduled_at,
      duration_minutes: lessonData.duration_minutes ?? undefined,
    }),
  });
}

/**
 * Sync a saved lesson to its Google Calendar event: a cancelled lesson loses the
 * event, a restored one (`previousStatus` was cancelled) gets a new one, any
 * other is patched with `updates`.
 */
export async function syncLessonUpdate(
  supabase: SupabaseClient,
  lessonData: LessonData,
  updates: LessonUpdates,
  previousStatus?: string
): Promise<CalendarSyncResult> {
  try {
    const isCancelled = lessonData.status === CANCELLED;
    const isRestored = previousStatus === CANCELLED && !isCancelled;
    const eventId = lessonData.google_event_id;
    if (!eventId) {
      return isRestored ? syncLessonCreation(supabase, lessonData) : SYNCED;
    }

    const googleUser = await connectedGoogleUser(supabase, lessonData.teacher_id);
    if (!googleUser) return SYNCED;

    if (isCancelled || isRestored) {
      // A restored lesson's old event may be gone already (cancelled in Google).
      if (!(await removeLinkedEvent(supabase, googleUser, lessonData.id, eventId))) return FAILED;
      return isRestored ? syncLessonCreation(supabase, lessonData) : SYNCED;
    }

    await patchEvent(googleUser, eventId, lessonData, updates);
    return SYNCED;
  } catch (error) {
    // Log error but don't fail the lesson update
    logger.error('Failed to update Google Calendar event:', error);
    return FAILED;
  }
}

/**
 * Sync lesson deletion to Google Calendar
 * Deletes the corresponding Google Calendar event if it exists
 */
export async function syncLessonDeletion(
  supabase: SupabaseClient,
  lessonId: string
): Promise<void> {
  try {
    // Fetch lesson to get Google event ID and teacher ID
    const { data: lesson, error } = await supabase
      .from('lessons')
      .select('google_event_id, teacher_id')
      .eq('id', lessonId)
      .single();

    if (error || !lesson) {
      return; // Lesson doesn't exist or error occurred
    }

    if (!lesson.google_event_id) {
      return; // No Google Calendar event to delete
    }

    const googleUser = await connectedGoogleUser(supabase, lesson.teacher_id);
    if (!googleUser) return;

    await deleteGoogleCalendarEvent(googleUser, lesson.google_event_id);

    // Lesson deleted from Google Calendar
  } catch (error) {
    // Log error but don't fail the lesson deletion
    logger.error('Failed to delete Google Calendar event:', error);
  }
}
