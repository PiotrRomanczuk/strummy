import { COUNTED_ABSENCE_ADMIN_ONLY, isCountedAbsenceRefusal } from '@/lib/access/billing-access';
import { lessonEditableBy } from '@/lib/access/lesson-access';
import { LessonInputSchema, type LessonSaveWarning } from '@/schemas/LessonSchema';
import { ZodError } from 'zod';
import { prepareLessonForDb, handleLessonSongsUpdate } from '../utils';
import { followLessonUpdate } from '@/lib/notifications/lesson-follow-up';
import { lessonBefore } from '../lesson-status';
import { validateMutationPermission } from '@/lib/auth/permissions';
import { logger } from '@/lib/logger';
import type { UserProfile, SupabaseClient } from './types';

/** Fixed refusal texts: database messages are logged, never returned. */
export const LESSON_NOT_YOUR_STUDENT = 'You can only schedule lessons with your own students';
const LESSON_UPDATE_FAILED = 'Failed to update lesson';
/** Postgres insufficient_privilege: RLS or the lesson pair guard refused the write. */
const RLS_VIOLATION = '42501';

const ALLOWED_UPDATE_FIELDS = [
  'student_id',
  'teacher_id',
  'title',
  'notes',
  'scheduled_at',
  'status',
  'duration_minutes',
  'format',
];

/** A change to any of these reaches the lesson's calendar event. */
const CALENDAR_FIELDS = ['title', 'scheduled_at', 'duration_minutes', 'notes', 'status'];

/** A teacher moving a lesson to a student without an active link gets 403 (migration 20261223160000). */
function updateFailure(error: { code?: string; message: string }): {
  status: number;
  error: string;
} {
  if (error.code === 'PGRST116') return { error: 'Lesson not found', status: 404 };
  if (isCountedAbsenceRefusal(error)) return { error: COUNTED_ABSENCE_ADMIN_ONLY, status: 403 };
  if (error.code === RLS_VIOLATION) return { error: LESSON_NOT_YOUR_STUDENT, status: 403 };
  logger.error('Lesson update failed', { code: error.code, error: error.message });
  return { error: LESSON_UPDATE_FAILED, status: 500 };
}

export async function updateLessonHandler(
  supabase: SupabaseClient,
  user: { id: string } | null,
  profile: UserProfile | null,
  id: string,
  body: unknown
): Promise<{
  lesson?: unknown;
  status: number;
  error?: string;
  /** With an error: what else did not follow the saved lesson. */
  warnings?: LessonSaveWarning[];
}> {
  if (!user) return { error: 'Unauthorized', status: 401 };
  if (!profile) return { error: 'Profile not found', status: 404 };

  if (!validateMutationPermission(profile)) {
    return { error: 'Only admins and teachers can update lessons', status: 403 };
  }
  // Only the lesson's own teacher (or an admin); another teacher's lesson is
  // "not found", as RLS would answer. Checked before any side effect.
  if (!(await lessonEditableBy(supabase, profile, id))) {
    return { error: 'Lesson not found', status: 404 };
  }

  try {
    const validatedData = LessonInputSchema.partial().parse(body);
    const { song_ids, ...lessonData } = validatedData;

    const dbData = prepareLessonForDb(lessonData);
    const updateData = Object.keys(dbData)
      .filter((key) => ALLOWED_UPDATE_FIELDS.includes(key) && dbData[key] !== undefined)
      .reduce(
        (obj, key) => {
          obj[key] = dbData[key];
          return obj;
        },
        {} as Record<string, unknown>
      );

    const before =
      updateData.status || updateData.scheduled_at ? await lessonBefore(supabase, id) : undefined;
    let data;
    if (Object.keys(updateData).length > 0) {
      const result = await supabase
        .from('lessons')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();
      if (result.error) return updateFailure(result.error);
      data = result.data;
    } else {
      const result = await supabase.from('lessons').select().eq('id', id).single();
      if (result.error) return updateFailure(result.error);
      data = result.data;
    }

    const songs = song_ids ? await handleLessonSongsUpdate(supabase, id, song_ids) : {};

    const warnings: LessonSaveWarning[] = [];
    const isCalendarChange = CALENDAR_FIELDS.some((key) => updateData[key] !== undefined);
    if (isCalendarChange) {
      const updates = {
        title: updateData.title as string | undefined,
        scheduled_at: updateData.scheduled_at as string | undefined,
        duration_minutes: updateData.duration_minutes as number | undefined,
        notes: updateData.notes as string | null | undefined,
      };
      const isStatusSet = Boolean(updateData.status);
      const calendar = await followLessonUpdate(supabase, data, updates, before, isStatusSet);
      if (calendar.failed) warnings.push('calendar_not_updated');
    }

    const unfinished = warnings.length > 0 ? { warnings } : {};
    if (songs.error) return { error: songs.error, status: 500, ...unfinished };

    // Lesson recap email handled by DB trigger tr_notify_lesson_completed
    return { lesson: { ...data, ...unfinished }, status: 200 };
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
