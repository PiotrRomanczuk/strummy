/**
 * A lesson and its Google Calendar event are linked and unlinked together: an
 * event whose id the lesson does not remember could never be moved or removed.
 */

import { createGoogleCalendarEvent, deleteGoogleCalendarEvent } from '@/lib/google';
import { logger } from '@/lib/logger';
import type { SupabaseClient } from './calendar-lesson-lookups';

type NewEvent = Parameters<typeof createGoogleCalendarEvent>[1];

/** Google's answers for an event that no longer exists. */
const GONE = ['404', '410'];

function isGone(error: unknown): boolean {
  const { code, status } = (error ?? {}) as { code?: unknown; status?: unknown };
  return GONE.includes(String(code)) || GONE.includes(String(status));
}

async function deleteEvent(googleUser: string, eventId: string): Promise<boolean> {
  try {
    await deleteGoogleCalendarEvent(googleUser, eventId);
    return true;
  } catch (error) {
    if (isGone(error)) return true;
    logger.error('Failed to delete Google Calendar event:', error);
    return false;
  }
}

/** Creates the event and stores its id; false (and no event) when the id cannot be stored. */
export async function createLinkedEvent(
  supabase: SupabaseClient,
  googleUser: string,
  lessonId: string,
  event: NewEvent
): Promise<boolean> {
  const { eventId } = await createGoogleCalendarEvent(googleUser, event);
  const { data, error } = await supabase
    .from('lessons')
    .update({ google_event_id: eventId })
    .eq('id', lessonId)
    .select('id');
  // No row is an update the database's rules refused: that reports no error.
  if (!error && data?.length) return true;
  logger.error('Failed to store the Google event id', { lessonId, code: error?.code });
  await deleteEvent(googleUser, eventId);
  return false;
}

/** Deletes the lesson's event and forgets its id; false when the event is still there. */
export async function removeLinkedEvent(
  supabase: SupabaseClient,
  googleUser: string,
  lessonId: string,
  eventId: string
): Promise<boolean> {
  if (!(await deleteEvent(googleUser, eventId))) return false;
  const { error } = await supabase
    .from('lessons')
    .update({ google_event_id: null })
    .eq('id', lessonId);
  if (error) logger.error('Failed to clear the Google event id', { lessonId, code: error.code });
  return true;
}
