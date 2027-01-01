'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import {
  TheoryCourseAccessInputSchema,
  TheoryCourseInputSchema,
  TheoryLessonInputSchema,
} from '@/schemas/TheoryLessonSchema';
import { createLogger } from '@/lib/logger';
import { authorizeTheoryWrite, isTheoryId, theoryWriteFailure } from './theory-action-auth';

const log = createLogger('theory');

/** The policies let only the author or an admin through: no row changed means not theirs. */
const NOT_THE_AUTHOR = theoryWriteFailure('forbidden');

/** The database's own words go to nobody: its code to the log, ours to the caller. */
function writeFailed(action: string, { code }: { code: string }) {
  log.error(`${action} failed`, { code });
  return theoryWriteFailure(code === '42501' ? 'forbidden' : 'unknown');
}

// ============================================================================
// COURSES
// ============================================================================

/** Throws when the read fails (error.tsx offers a retry): an empty list means no courses. */
export async function getTheoryCourses() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('theoretical_courses')
    .select(
      `
      id, title, description, cover_image_url, level,
      is_published, is_starter, sort_order, created_at, created_by,
      theoretical_lessons(id)
    `
    )
    .is('deleted_at', null)
    .order('is_starter', { ascending: false })
    .order('sort_order', { ascending: true });

  if (error) {
    log.error('getTheoryCourses failed', { code: error.code });
    throw new Error('Could not load the theory courses');
  }

  return (data ?? []).map((c) => ({
    ...c,
    lesson_count: c.theoretical_lessons?.length ?? 0,
    theoretical_lessons: undefined,
  }));
}

/**
 * Null when there is no such course for the caller. Throws when the read fails,
 * so that a failure is not told as "not found".
 */
export async function getTheoryCourse(courseId: string) {
  if (!isTheoryId(courseId)) return null;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('theoretical_courses')
    .select(
      `
      *,
      creator:teacher_cards!theoretical_courses_created_by_fkey(id, full_name),
      lessons:theoretical_lessons(
        id, title, excerpt, is_published, sort_order, created_at
      )
    `
    )
    .eq('id', courseId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    log.error('getTheoryCourse failed', { code: error.code });
    throw new Error('Could not load the theory course');
  }

  // Sort lessons by sort_order
  if (data?.lessons) {
    data.lessons.sort(
      (a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order
    );
  }

  return data;
}

export async function createTheoryCourse(input: unknown) {
  const auth = await authorizeTheoryWrite([]);
  if ('error' in auth) return auth;

  const parsed = TheoryCourseInputSchema.safeParse(input);
  if (!parsed.success) return theoryWriteFailure('validation');

  const supabase = await createClient();

  // Get next sort_order
  const { data: maxRow } = await supabase
    .from('theoretical_courses')
    .select('sort_order')
    .is('deleted_at', null)
    .order('sort_order', { ascending: false })
    .limit(1)
    .single();

  const nextOrder = (maxRow?.sort_order ?? -1) + 1;

  const { data, error } = await supabase
    .from('theoretical_courses')
    .insert({
      ...parsed.data,
      cover_image_url: parsed.data.cover_image_url || null,
      created_by: auth.profileId,
      sort_order: nextOrder,
      published_at: parsed.data.is_published ? new Date().toISOString() : null,
    })
    .select('id')
    .single();

  if (error) return writeFailed('createTheoryCourse', error);

  revalidatePath('/dashboard/theory');
  return { success: true, courseId: data.id };
}

export async function updateTheoryCourse(courseId: string, input: unknown) {
  const auth = await authorizeTheoryWrite([courseId]);
  if ('error' in auth) return auth;

  const parsed = TheoryCourseInputSchema.safeParse(input);
  if (!parsed.success) return theoryWriteFailure('validation');

  const supabase = await createClient();

  // Check if published state changed
  const { data: existing } = await supabase
    .from('theoretical_courses')
    .select('is_published')
    .eq('id', courseId)
    .single();

  const publishedAt =
    parsed.data.is_published && !existing?.is_published ? new Date().toISOString() : undefined;

  const updateData: Record<string, unknown> = {
    ...parsed.data,
    // An emptied field arrives as undefined, which an update would skip.
    description: parsed.data.description || null,
    cover_image_url: parsed.data.cover_image_url || null,
  };
  if (publishedAt) updateData.published_at = publishedAt;

  const { data: changed, error } = await supabase
    .from('theoretical_courses')
    .update(updateData)
    .eq('id', courseId)
    .select('id');

  if (error) return writeFailed('updateTheoryCourse', error);
  if (changed.length === 0) return NOT_THE_AUTHOR;

  revalidatePath('/dashboard/theory');
  revalidatePath(`/dashboard/theory/${courseId}`);
  return { success: true };
}

/**
 * Soft delete, chapters included. Through a function, because the read policies
 * hide a deleted row and so refuse an update that makes one.
 */
export async function deleteTheoryCourse(courseId: string) {
  const auth = await authorizeTheoryWrite([courseId]);
  if ('error' in auth) return auth;

  const supabase = await createClient();

  const { data: isDeleted, error } = await supabase.rpc('theory_delete_course', {
    p_course_id: courseId,
  });

  if (error) return writeFailed('deleteTheoryCourse', error);
  if (!isDeleted) return NOT_THE_AUTHOR;

  revalidatePath('/dashboard/theory');
  return { success: true };
}

// ============================================================================
// LESSONS (CHAPTERS)
// ============================================================================

/** Null and errors as in `getTheoryCourse`. */
export async function getTheoryLesson(lessonId: string) {
  if (!isTheoryId(lessonId)) return null;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('theoretical_lessons')
    .select(
      `
      *,
      course:theoretical_courses(id, title, created_by)
    `
    )
    .eq('id', lessonId)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    log.error('getTheoryLesson failed', { code: error.code });
    throw new Error('Could not load the theory chapter');
  }

  return data;
}

export async function createTheoryLesson(courseId: string, input: unknown) {
  const auth = await authorizeTheoryWrite([courseId]);
  if ('error' in auth) return auth;

  const parsed = TheoryLessonInputSchema.safeParse(input);
  if (!parsed.success) return theoryWriteFailure('validation');

  const supabase = await createClient();

  // Get next sort_order for this course
  const { data: maxRow } = await supabase
    .from('theoretical_lessons')
    .select('sort_order')
    .eq('course_id', courseId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: false })
    .limit(1)
    .single();

  const nextOrder = (maxRow?.sort_order ?? -1) + 1;

  const { data, error } = await supabase
    .from('theoretical_lessons')
    .insert({
      ...parsed.data,
      course_id: courseId,
      sort_order: nextOrder,
      published_at: parsed.data.is_published ? new Date().toISOString() : null,
    })
    .select('id')
    .single();

  if (error) return writeFailed('createTheoryLesson', error);

  revalidatePath(`/dashboard/theory/${courseId}`);
  return { success: true, lessonId: data.id };
}

export async function updateTheoryLesson(lessonId: string, courseId: string, input: unknown) {
  const auth = await authorizeTheoryWrite([lessonId, courseId]);
  if ('error' in auth) return auth;

  const parsed = TheoryLessonInputSchema.safeParse(input);
  if (!parsed.success) return theoryWriteFailure('validation');

  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('theoretical_lessons')
    .select('is_published')
    .eq('id', lessonId)
    .single();

  const publishedAt =
    parsed.data.is_published && !existing?.is_published ? new Date().toISOString() : undefined;

  const updateData: Record<string, unknown> = {
    ...parsed.data,
    // An emptied field arrives as undefined, which an update would skip.
    excerpt: parsed.data.excerpt || null,
  };
  if (publishedAt) updateData.published_at = publishedAt;

  const { data: changed, error } = await supabase
    .from('theoretical_lessons')
    .update(updateData)
    .eq('id', lessonId)
    .select('id');

  if (error) return writeFailed('updateTheoryLesson', error);
  if (changed.length === 0) return NOT_THE_AUTHOR;

  revalidatePath(`/dashboard/theory/${courseId}`);
  revalidatePath(`/dashboard/theory/${courseId}/${lessonId}`);
  return { success: true };
}

export async function deleteTheoryLesson(lessonId: string, courseId: string) {
  const auth = await authorizeTheoryWrite([lessonId, courseId]);
  if ('error' in auth) return auth;

  const supabase = await createClient();

  const { data: isDeleted, error } = await supabase.rpc('theory_delete_lesson', {
    p_lesson_id: lessonId,
  });

  if (error) return writeFailed('deleteTheoryLesson', error);
  if (!isDeleted) return NOT_THE_AUTHOR;

  revalidatePath(`/dashboard/theory/${courseId}`);
  return { success: true };
}

// ============================================================================
// ACCESS CONTROL
// ============================================================================

export async function getCourseAccess(courseId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('theoretical_course_access')
    .select(
      `
      id, course_id, profile_id, granted_by, granted_at,
      user:profiles!theoretical_course_access_profile_id_fkey(id, full_name, email)
    `
    )
    .eq('course_id', courseId)
    .order('granted_at', { ascending: false });

  if (error) {
    log.error('getCourseAccess failed', { code: error.code });
    return [];
  }

  // TypeScript workaround: Supabase infers user as array but it's a single object
  return (data ?? []) as unknown as Array<{
    id: string;
    course_id: string;
    profile_id: string;
    granted_by: string;
    granted_at: string;
    user: { id: string; full_name: string | null; email: string } | null;
  }>;
}

export async function grantCourseAccess(courseId: string, userIds: string[]) {
  const auth = await authorizeTheoryWrite([courseId]);
  if ('error' in auth) return auth;

  const parsed = TheoryCourseAccessInputSchema.safeParse({
    course_id: courseId,
    user_ids: userIds,
  });
  if (!parsed.success) return theoryWriteFailure('validation');

  const supabase = await createClient();

  const rows = parsed.data.user_ids.map((userId) => ({
    course_id: courseId,
    profile_id: userId,
    granted_by: auth.profileId,
  }));

  const { error } = await supabase
    .from('theoretical_course_access')
    .upsert(rows, { onConflict: 'course_id,profile_id', ignoreDuplicates: true });

  if (error) return writeFailed('grantCourseAccess', error);

  revalidatePath(`/dashboard/theory/${courseId}`);
  return { success: true };
}

export async function revokeCourseAccess(courseId: string, userId: string) {
  const auth = await authorizeTheoryWrite([courseId, userId]);
  if ('error' in auth) return auth;

  const supabase = await createClient();

  const { data: revoked, error } = await supabase
    .from('theoretical_course_access')
    .delete()
    .eq('course_id', courseId)
    .eq('profile_id', userId)
    .select('id');

  if (error) return writeFailed('revokeCourseAccess', error);
  if (revoked.length === 0) return theoryWriteFailure('not_found');

  revalidatePath(`/dashboard/theory/${courseId}`);
  return { success: true };
}

export async function getStudentsList() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email')
    .eq('is_student', true)
    .eq('is_active', true)
    .order('full_name');

  if (error) {
    log.error('getStudentsList failed', { code: error.code });
    return [];
  }

  return data ?? [];
}
