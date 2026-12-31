'use server';

import * as z from 'zod';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { ACTION_FORBIDDEN, ACTION_UNAUTHORIZED, runAction } from '@/lib/auth/action-auth';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import { PracticeSessionInputSchema } from '@/schemas/PracticeSessionSchema';
import { createLogger } from '@/lib/logger';
import {
  practiceFailure,
  type PracticeErrorCode,
  type PracticeFailure,
} from '@/lib/services/practice-errors';
import { readPracticeHistory, type PracticeHistory } from '@/lib/services/practice-history';

export type { PracticeSessionWithSong, PracticeTotals } from '@/lib/services/practice-history';

const log = createLogger('practice-actions');

const DENIED: Record<string, PracticeErrorCode> = {
  [ACTION_UNAUTHORIZED]: 'unauthorized',
  [ACTION_FORBIDDEN]: 'forbidden',
  [TEST_ACCOUNT_MUTATION_ERROR]: 'demo_blocked',
};
/** A refusal of the action gate, as a practice failure with its code. */
const denied = (error: string) => practiceFailure(DENIED[error] ?? 'forbidden');

const UUID = z.string().uuid();

/**
 * Log a practice session for the currently authenticated student.
 * The DB trigger auto-updates student_repertoire practice metrics.
 */
export async function logPracticeSession(
  input: unknown
): Promise<{ success: true; sessionId: string } | PracticeFailure> {
  // 1–2. Session, profile and the demo-account block: the action gate.
  return runAction(
    { name: 'logPracticeSession', write: true },
    ({ profileId }) => insertPracticeSession(profileId, input),
    denied
  );
}

async function insertPracticeSession(profileId: string, input: unknown) {
  // 3. Validate input; the schema's messages are the Polish texts the form shows.
  const parsed = PracticeSessionInputSchema.safeParse(input);
  if (!parsed.success) return practiceFailure('invalid_input', parsed.error.issues[0].message);

  // 4. Insert practice session — student_id is a profiles.id FK (RLS
  // `practice_sessions_insert_own` checks it against current_profile_id(),
  // which is never the same as auth.uid() for a claimed shadow student).
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('practice_sessions')
    .insert({
      student_id: profileId,
      song_id: parsed.data.song_id ?? null,
      duration_minutes: parsed.data.duration_minutes,
      bpm_practiced: parsed.data.bpm_practiced ?? null,
      notes: parsed.data.notes ?? null,
    })
    .select('id')
    .single();

  if (error) {
    // The code only: the notes are the student's own words.
    log.error('Failed to log practice session', { code: error.code });
    return practiceFailure('save_failed');
  }

  // 5. Revalidate relevant paths
  revalidatePractice();
  return { success: true as const, sessionId: data.id };
}

function revalidatePractice() {
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/repertoire');
  revalidatePath('/dashboard/practice');
}

/**
 * Fetch the student's repertoire songs for the practice form dropdown.
 * Returns a lightweight list of song_id + title + author.
 */
export async function getStudentRepertoireSongs(): Promise<
  { songs: Array<{ songId: string; title: string; author: string | null }> } | PracticeFailure
> {
  return runAction(
    { name: 'getStudentRepertoireSongs' },
    ({ profileId }) => readRepertoireSongs(profileId),
    denied
  );
}

type RepertoireSong = { song: { id: string; title: string; author: string | null } };

async function readRepertoireSongs(profileId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('student_repertoire')
    .select('id, song_id, song:songs!inner(id, title, author)')
    .eq('student_id', profileId)
    .eq('is_active', true)
    .order('priority', { ascending: true });

  if (error) {
    log.error('Failed to fetch repertoire songs', { code: error.code });
    return practiceFailure('load_failed');
  }

  const songs = (data as unknown as RepertoireSong[]).map(({ song }) => ({
    songId: song.id,
    title: song.title,
    author: song.author,
  }));
  return { songs };
}

/**
 * Read practice-session history: the latest 50 sessions and the totals of all of them. Students see their own
 * sessions (RLS `practice_sessions_select_own`); staff may pass a `studentId` and read it via
 * `practice_sessions_select_staff`. A failed read is `load_failed`, never an empty history.
 */
export async function getPracticeSessions(
  studentId?: string
): Promise<PracticeHistory | PracticeFailure> {
  if (studentId !== undefined && !UUID.safeParse(studentId).success) {
    return practiceFailure('invalid_input');
  }
  return runAction(
    { name: 'getPracticeSessions' },
    async ({ profileId }) =>
      (await readPracticeHistory(studentId ?? profileId)) ?? practiceFailure('load_failed'),
    denied
  );
}

/**
 * Undo a practice session logged today. RLS
 * (`practice_sessions_delete_own_today`) is the authority: a next-day delete
 * matches 0 rows. The AFTER DELETE trigger reverses the practice metrics.
 */
export async function deletePracticeSession(
  id: string
): Promise<{ success: true } | PracticeFailure> {
  if (!UUID.safeParse(id).success) return practiceFailure('invalid_input');
  return runAction(
    { name: 'deletePracticeSession', write: true },
    () => deleteSessionLoggedToday(id),
    denied
  );
}

async function deleteSessionLoggedToday(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('practice_sessions')
    .delete()
    .eq('id', id)
    .select('id');

  if (error) {
    log.error('Failed to delete practice session', { code: error.code });
    return practiceFailure('delete_failed');
  }

  // 0 rows ⇒ RLS rejected (not same-day / not owner).
  if (!data || data.length === 0) return practiceFailure('not_same_day');

  revalidatePractice();
  return { success: true as const };
}
