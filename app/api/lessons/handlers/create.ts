import { LessonInputSchema } from '@/schemas/LessonSchema';
import { ZodError } from 'zod';
import { addSongsToLesson, insertLessonRecord } from '../utils';
import { syncLessonCreation } from '@/lib/services/calendar-lesson-sync';
import { validateMutationPermission } from '@/lib/auth/permissions';
import { resolveStudent } from '@/app/actions/lesson-edit.helpers';
import { logger } from '@/lib/logger';
import { mayTeachStudentAs } from '@/lib/access/teacher-student-check';
import type { LessonSaveWarning } from '@/schemas/LessonSaveWarning';
import type { UserProfile, SupabaseClient } from './types';

type StudentFailure = Extract<Awaited<ReturnType<typeof resolveStudent>>, { ok: false }>;

/** A lookup or shadow creation that failed on our side is a 500 with fixed text. */
function resolvedStudentFailure(resolved: StudentFailure): { status: number; error: string } {
  if (resolved.serverError) return { error: 'Failed to create the student', status: 500 };
  return { error: resolved.error, status: resolved.ambiguous ? 409 : 400 };
}

/**
 * `actorProfileId` is the caller's profiles.id. teacher_id holds a profile id,
 * which differs from the auth id for any account created from a shadow
 * profile — comparing with the auth id refused such teachers their own lessons.
 */
export async function createLessonHandler(
  supabase: SupabaseClient,
  actorProfileId: string | null,
  profile: UserProfile | null,
  body: unknown
): Promise<{ lesson?: unknown; status: number; error?: string }> {
  if (!actorProfileId) return { error: 'Unauthorized', status: 401 };
  if (!profile) return { error: 'Profile not found', status: 404 };

  if (!validateMutationPermission(profile)) {
    return { error: 'Only admins and teachers can create lessons', status: 403 };
  }

  try {
    // Mirrors `createLessonAction` (the form's server action): a
    // caller may pass `student_email` instead of a raw `student_id` UUID —
    // resolved to an existing profile or an inline shadow student before
    // the strict UUID schema below ever sees it.
    const rawBody = (body ?? {}) as Record<string, unknown>;
    if (!rawBody.student_id && typeof rawBody.student_email === 'string') {
      // A teacher's new student is linked to them first: only an admin's lesson starts a link.
      const linkTeacherId = profile.isAdmin ? undefined : actorProfileId;
      const resolved = await resolveStudent(undefined, rawBody.student_email, linkTeacherId);
      if (!resolved.ok) return resolvedStudentFailure(resolved);
      rawBody.student_id = resolved.studentId;
    }

    const validatedData = LessonInputSchema.parse(rawBody);
    const { song_ids, ...lessonData } = validatedData;

    if (lessonData.teacher_id) {
      const { data: teacher, error: teacherError } = await supabase
        .from('profiles')
        .select('id, is_teacher')
        .eq('id', lessonData.teacher_id)
        .single();

      if (teacherError || !teacher) return { error: 'Teacher not found', status: 400 };
      if (!teacher.is_teacher && !profile.isAdmin)
        return { error: 'Specified user is not a teacher', status: 400 };
      if (!profile.isAdmin && lessonData.teacher_id !== actorProfileId)
        return { error: 'Teachers can only create lessons for themselves', status: 403 };
    }

    if (lessonData.student_id) {
      const { data: student, error: studentError } = await supabase
        .from('profiles')
        .select('id, is_student')
        .eq('id', lessonData.student_id)
        .single();

      if (studentError || !student) return { error: 'Student not found', status: 400 };
      if (!student.is_student) return { error: 'Specified user is not a student', status: 400 };

      // The route writes with the service role (API keys have no session), so
      // the lessons insert policy (may_teach_student) does not run: ask it here.
      // A teacher needs an active link; an unlinked student is assigned by an admin.
      const actor = { profileId: actorProfileId, isAdmin: profile.isAdmin };
      if (!(await mayTeachStudentAs(supabase, actor, lessonData.student_id))) {
        return { error: 'You can only create lessons for your own students', status: 403 };
      }
    }

    const { data, error } = await insertLessonRecord(supabase, lessonData);
    if (error) {
      logger.error('Supabase insert error:', error);
      return { error: 'Failed to create lesson', status: 500 };
    }

    const warnings: LessonSaveWarning[] = [];
    if (song_ids && song_ids.length > 0) {
      const songs = await addSongsToLesson(supabase, data.id, song_ids);
      if (songs.error) warnings.push('songs_not_saved');
    }

    const calendar = await syncLessonCreation(supabase, data);
    if (calendar.failed) warnings.push('calendar_not_updated');
    // Still 201: the lesson exists, and a retry would make a second one.
    const lesson = warnings.length > 0 ? { ...data, warnings } : data;
    return { lesson, status: 201 };
  } catch (error) {
    if (error instanceof ZodError) {
      return {
        error: `Validation error: ${error.issues.map((e) => e.message).join(', ')}`,
        status: 400,
      };
    }
    return { error: 'Internal server error', status: 500 };
  }
}
