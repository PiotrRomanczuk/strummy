import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { createLogger } from '@/lib/logger';
import { isStudentEmailEnabled } from '@/lib/services/student-email-gate';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/types/database.types';

import { isSameTime, lessonChange, LESSON_CHANGE_TYPES, type LessonState } from './lesson-change';
import { queueNotification } from './queue-notification';

const log = createLogger('lesson-change-mail');

type Admin = SupabaseClient<Database>;

interface LessonRow {
  id: string;
  student_id: string;
  teacher_id: string;
  status: string;
  scheduled_at: string;
  updated_at: string;
  deleted_at: string | null;
}

const PENDING = { entity_type: 'lesson', status: 'pending' } as const;
const TYPES = [...LESSON_CHANGE_TYPES] as ('lesson_cancelled' | 'lesson_rescheduled')[];

/**
 * What the student was last told. A mail that still waits in the queue has told
 * them nothing, so the oldest waiting one remembers what they know.
 */
async function withdrawWaiting(
  admin: Admin,
  lesson: LessonRow,
  before: LessonState
): Promise<LessonState> {
  const { data, error } = await admin
    .from('notification_queue')
    .update({ status: 'cancelled', processed_at: new Date().toISOString() })
    .match({ ...PENDING, entity_id: lesson.id, recipient_profile_id: lesson.student_id })
    .in('notification_type', TYPES)
    .select('created_at, template_data');
  if (error) throw new Error(`waiting lesson mails could not be withdrawn (${error.code})`);

  const [oldest] = (data ?? []).sort((a, b) =>
    (a.created_at ?? '').localeCompare(b.created_at ?? '')
  );
  const known = (oldest?.template_data as { known?: LessonState } | null)?.known;
  return known ?? before;
}

async function teacherName(admin: Admin, teacherId: string): Promise<string | null> {
  const { data } = await admin
    .from('profiles')
    .select('full_name')
    .eq('id', teacherId)
    .maybeSingle();
  return data?.full_name ?? null;
}

/**
 * After one lesson was saved in Strummy: queue the mail that it was cancelled or
 * moved. One row for the student; the pipeline adds the parent's copy, asks the
 * preferences of each and formats the times in each one's language. The in-app
 * notice is not its business: the lessons triggers write it.
 *
 * Called by the two single-lesson saves only. Changes that come in bulk or from
 * Google Calendar stay in the app, and Cal.com writes to its guests itself.
 *
 * Several saves before the queue is drained become one mail, from the time the
 * student knows to the last one, or none when the lesson is back where it was.
 *
 * The service role is needed for the queue; the caller has already saved the
 * lesson with the teacher's own client. Never throws: the lesson is saved.
 */
export async function queueLessonChangeMail(
  lesson: LessonRow,
  previous: { status: string; scheduled_at: string; student_id: string } | undefined
): Promise<void> {
  if (!previous || lesson.deleted_at || previous.student_id !== lesson.student_id) return;
  const isUntouched =
    previous.status === lesson.status && isSameTime(previous.scheduled_at, lesson.scheduled_at);
  // While the switch is off nothing may pile up in the queue for the day it goes on.
  if (isUntouched || !TYPES.some((type) => isStudentEmailEnabled(type))) return;

  try {
    const admin = createAdminClient();
    const before = { status: previous.status, scheduledAt: previous.scheduled_at };
    const known = await withdrawWaiting(admin, lesson, before);
    const change = lessonChange(known, { status: lesson.status, scheduledAt: lesson.scheduled_at });
    if (!change || !isStudentEmailEnabled(change.type)) return;

    await queueNotification(
      {
        type: change.type,
        recipientUserId: lesson.student_id,
        templateData: {
          ...change.templateData,
          known,
          savedAt: lesson.updated_at,
          teacherName: await teacherName(admin, lesson.teacher_id),
        },
        entityType: 'lesson',
        entityId: lesson.id,
        priority: 8,
      },
      admin
    );
  } catch (error) {
    log.error('The mail about a changed lesson was not queued', { error, lessonId: lesson.id });
  }
}
