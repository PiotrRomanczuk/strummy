'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import {
  type ChordQuizAttemptInput,
  type ChordQuizSaveError,
  ChordQuizSessionSchema,
} from '@/schemas/ChordQuizAttemptSchema';
import { notifyTeacherOfCompletion } from '@/lib/services/assignment-completion-notifier';
import { createLogger } from '@/lib/logger';
import { PG_CHECK_VIOLATION, PG_INSUFFICIENT_PRIVILEGE } from '@/lib/api/pg-error-codes';
import { updateChordSRSBatch } from './chord-srs';

const log = createLogger('chord-quiz-actions');

/** `inserted`: answers stored by this call; those an earlier try stored are not counted. */
type SubmitResult = { success: true; inserted: number } | { error: ChordQuizSaveError };

/** Refusals of `student_complete_chord_drill`, as codes the summary translates. */
const DRILL_REFUSALS: Record<string, ChordQuizSaveError> = {
  [PG_INSUFFICIENT_PRIVILEGE]: 'drill_not_yours',
  [PG_CHECK_VIOLATION]: 'drill_closed',
  P0002: 'drill_missing',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * ASG-4: stamp the drill result back onto the assignment, which completes it.
 * Unlike the SRS update, this is the point of a drill — a failure is returned so
 * the student can send the round again (`storeAttempts` keeps each answer once).
 * Null when it is saved.
 */
async function completeDrill(
  supabase: Awaited<ReturnType<typeof createClient>>,
  assignmentId: string,
  score: number,
  total: number
): Promise<{ error: ChordQuizSaveError } | null> {
  if (!UUID_RE.test(assignmentId)) return { error: 'drill_missing' };

  // Read before the drill completes it: another round of the same drill is no
  // news to the teacher.
  const { data: homework, error: readError } = await supabase
    .from('assignments')
    .select('id, title, teacher_id, student_id, status')
    .eq('id', assignmentId)
    .maybeSingle();
  if (readError) {
    log.warn('Drill homework not readable, its teacher is not told', {
      assignmentId,
      code: readError.code,
    });
  }

  const { error } = await supabase.rpc('student_complete_chord_drill', {
    p_assignment_id: assignmentId,
    p_score: score,
    p_total: total,
  });
  if (error) {
    log.error('Failed to record chord drill result', { assignmentId, code: error.code });
    return { error: DRILL_REFUSALS[error.code] ?? 'save_failed' };
  }

  if (homework && homework.status !== 'completed') await notifyTeacherOfCompletion(homework);
  revalidatePath(`/dashboard/assignments/${assignmentId}`);
  return null;
}

/**
 * Stores the answers and moves their repetition schedule. An answer whose id is
 * already there is skipped, and only new ones move the schedule: a round sent
 * again counts once for XP and repetition, whatever became of the first reply.
 */
async function storeAttempts(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profileId: string,
  attempts: ChordQuizAttemptInput[]
): Promise<{ inserted: number } | { error: ChordQuizSaveError }> {
  const rows = attempts.map((attempt) => ({
    id: attempt.id,
    student_id: profileId,
    chord_id: attempt.chord_id,
    selected_answer: attempt.selected_answer,
    is_correct: attempt.is_correct,
    response_time_ms: attempt.response_time_ms ?? null,
  }));

  const { data, error } = await supabase
    .from('chord_quiz_attempts')
    .upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
    .select('id');
  if (error) {
    log.error('Failed to submit chord quiz session', { attempts: rows.length, code: error.code });
    return { error: 'save_failed' };
  }

  // Update SRS state — non-blocking; quiz save already succeeded above.
  const stored = new Set(data.map((row) => row.id));
  const srsResult = await updateChordSRSBatch(
    attempts
      .filter((a) => stored.has(a.id))
      .map((a) => ({ chord_id: a.chord_id, is_correct: a.is_correct }))
  );
  if ('error' in srsResult) {
    log.warn('SRS update failed after quiz submit', { error: srsResult.error });
  }
  return { inserted: stored.size };
}

/**
 * Persist a batch of chord-quiz attempts for the currently authenticated student.
 * One round-trip per session. The student_id is taken from the session, never the input.
 * Safe to call again with the same answers.
 *
 * When `drillAssignmentId` is given, this is a teacher-assigned chord drill (ASG-4):
 * after logging attempts + SRS, the score is stamped back onto the assignment via
 * the `student_complete_chord_drill` RPC (the DB-scoped student write path).
 */
export async function submitChordQuizSession(
  input: unknown,
  drillAssignmentId?: string
): Promise<SubmitResult> {
  const { user, profileId, isDevelopment } = await getUserWithRolesSSR();
  if (guardTestAccountMutation(isDevelopment)) return { error: 'demo_account' };
  if (!user || !profileId) return { error: 'signed_out' };

  const parsed = ChordQuizSessionSchema.safeParse(input);
  if (!parsed.success) return { error: 'invalid' };

  const supabase = await createClient();
  const stored = await storeAttempts(supabase, profileId, parsed.data);
  if ('error' in stored) return stored;

  if (drillAssignmentId) {
    const score = parsed.data.filter((a) => a.is_correct).length;
    const refusal = await completeDrill(supabase, drillAssignmentId, score, parsed.data.length);
    if (refusal) return refusal;
  }

  revalidatePath('/dashboard/skills/chord-quiz');
  return { success: true, inserted: stored.inserted };
}
