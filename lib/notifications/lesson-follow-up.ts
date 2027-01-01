import 'server-only';

import { syncLessonUpdate, type CalendarSyncResult } from '@/lib/services/calendar-lesson-sync';

import { queueLessonChangeMail } from './lesson-change-mail';

export { syncLessonCreation } from '@/lib/services/calendar-lesson-sync';

type Sync = Parameters<typeof syncLessonUpdate>;
type Before = Parameters<typeof queueLessonChangeMail>[1];

/**
 * What follows one lesson saved in Strummy, outside the lesson itself: the mail
 * to the student when it was cancelled or moved, and the Google Calendar event.
 * `before` is the lesson as it was; the calendar needs it only when the save
 * set the status.
 */
export async function followLessonUpdate(
  supabase: Sync[0],
  lesson: Sync[1] & Parameters<typeof queueLessonChangeMail>[0],
  updates: Sync[2],
  before: Before,
  isStatusSet: boolean
): Promise<CalendarSyncResult> {
  await queueLessonChangeMail(lesson, before);
  return syncLessonUpdate(supabase, lesson, updates, isStatusSet ? before?.status : undefined);
}
