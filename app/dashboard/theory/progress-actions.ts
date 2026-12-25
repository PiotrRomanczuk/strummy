'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
  authorizeTheoryAction,
  THEORY_NOT_ALLOWED,
  type TheoryActionFailure,
} from './theory-action-auth';
import { createLogger } from '@/lib/logger';

const log = createLogger('theory-progress');

const NOT_ALLOWED = THEORY_NOT_ALLOWED;
const FAILED = 'Could not save progress';

type Failure = TheoryActionFailure;
const authorize = authorizeTheoryAction;

function refresh(courseId: string, lessonId?: string) {
  revalidatePath(`/dashboard/theory/${courseId}`);
  if (lessonId) revalidatePath(`/dashboard/theory/${courseId}/${lessonId}`);
}

/**
 * The student finishes an open chapter. The database checks access and the
 * order (`theory_complete_lesson`) and opens the next chapter.
 */
export async function completeTheoryChapter(
  courseId: unknown,
  lessonId: unknown
): Promise<{ nextLessonId: string | null } | Failure> {
  const auth = await authorize(courseId, lessonId, 'student');
  if ('error' in auth) return auth;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_complete_lesson', {
    p_lesson_id: auth.ids.targetId,
  });
  if (error) {
    log.error('complete chapter failed', { code: error.code });
    return { error: error.code === '42501' ? NOT_ALLOWED : FAILED };
  }
  refresh(auth.ids.courseId, auth.ids.targetId);
  return { nextLessonId: data ?? null };
}

/** The student takes "finished" back; the chapter stays open. */
export async function uncompleteTheoryChapter(
  courseId: unknown,
  lessonId: unknown
): Promise<{ isUndone: boolean } | Failure> {
  const auth = await authorize(courseId, lessonId, 'student');
  if ('error' in auth) return auth;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_uncomplete_lesson', {
    p_lesson_id: auth.ids.targetId,
  });
  if (error) {
    log.error('uncomplete chapter failed', { code: error.code });
    return { error: FAILED };
  }
  refresh(auth.ids.courseId, auth.ids.targetId);
  return { isUndone: data === true };
}

/**
 * The course author (or an admin) opens the next closed chapter for one
 * student, ahead of the order. Ownership is checked in the database
 * (`theory_unlock_next_lesson`). `lessonId` is null when everything is open.
 */
export async function unlockNextTheoryChapter(
  courseId: unknown,
  profileId: unknown
): Promise<{ lessonId: string | null } | Failure> {
  const auth = await authorize(courseId, profileId, 'staff');
  if ('error' in auth) return auth;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_unlock_next_lesson', {
    p_course_id: auth.ids.courseId,
    p_profile_id: auth.ids.targetId,
  });
  if (error) {
    log.error('unlock chapter failed', { code: error.code });
    return { error: error.code === '42501' ? NOT_ALLOWED : FAILED };
  }
  refresh(auth.ids.courseId);
  return { lessonId: data ?? null };
}
