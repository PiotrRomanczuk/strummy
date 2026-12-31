import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

import { createLogger } from '@/lib/logger';
import { queueNotification } from '@/lib/services/notification-service';
import type { LessonDraftApply } from '@/schemas/LessonDraftApplySchema';

const log = createLogger('lesson-transcript-draft-apply');

/**
 * Writes an approved transcript draft into the lesson (CNT-8): title, notes
 * appended, optional COMPLETED, songs (the repertoire follows via
 * fn_sync_lesson_song_to_repertoire), homework and skills. The database function
 * `apply_lesson_draft` does it all in one transaction, with marking the draft
 * applied: a double click cannot apply it twice, and after a failure nothing is
 * written and the draft can be applied again. The student hears of the homework
 * once it is saved. `supabase` is the service-role client of managedLessonClient.
 */

export type ApplyDraftResult =
  | { ok: true; songs: number; newSongs: number; assignmentId: string | null; skills: number }
  | { ok: false; code: 'not_found' | 'not_ready' | 'write_failed'; message: string };

/** What `apply_lesson_draft` answers. */
type Outcome =
  | { outcome: 'not_found' | 'not_ready' }
  | { outcome: 'applied'; new_songs: number; assignment_id: string | null; student_id: string };

/** Fixed texts: the card translates them (lesson-summary-error.helpers.ts). */
const MESSAGES = {
  not_found: 'Lesson not found',
  not_ready: 'No draft ready to apply (missing or already applied)',
  write_failed: 'The draft was not saved and nothing was changed',
} as const;

const refused = (code: keyof typeof MESSAGES): ApplyDraftResult => ({
  ok: false,
  code,
  message: MESSAGES[code],
});

/** The checklist as the assignments table keeps it. */
const payloadOf = (input: LessonDraftApply) => ({
  ...input,
  assignment: input.assignment && {
    ...input.assignment,
    checklist: input.assignment.checklist.map((text) => ({ id: randomUUID(), text, done: false })),
  },
});

/** Same best-effort in-app notification as a hand-made assignment. */
async function notifyStudent(id: string, studentId: string, title: string): Promise<void> {
  try {
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE || '';
    await queueNotification({
      type: 'assignment_created',
      recipientUserId: studentId,
      templateData: {
        assignmentTitle: title,
        assignmentLink: `${baseUrl}/dashboard/assignments/${id}`,
      },
      entityType: 'assignment',
      entityId: id,
      priority: 6,
    });
  } catch (error) {
    log.error('[apply] assignment_created notification failed', { error });
  }
}

export async function applyLessonDraft(
  supabase: SupabaseClient,
  lessonId: string,
  input: LessonDraftApply
): Promise<ApplyDraftResult> {
  const { data, error } = await supabase.rpc('apply_lesson_draft', {
    p_lesson_id: lessonId,
    p_draft: payloadOf(input),
  });
  if (error) {
    log.error('[apply] draft not applied', { lessonId, code: error.code, error: error.message });
    return refused('write_failed');
  }
  const applied = data as Outcome;
  if (applied.outcome !== 'applied') return refused(applied.outcome);

  const assignmentId = applied.assignment_id;
  if (assignmentId && input.assignment) {
    await notifyStudent(assignmentId, applied.student_id, input.assignment.title);
  }
  const songs = input.songs.length;
  log.info('[apply] draft applied', { lessonId, songs, newSongs: applied.new_songs, assignmentId });
  return {
    ok: true,
    songs,
    newSongs: applied.new_songs,
    assignmentId,
    skills: input.skills.length,
  };
}
