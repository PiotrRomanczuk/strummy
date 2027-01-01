'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import {
  LessonInputSchema,
  type LessonInput,
  type LessonFormat,
  type LessonSaveWarning,
} from '@/schemas/LessonSchema';
import {
  insertLessonRecord,
  addSongsToLesson,
  handleLessonSongsUpdate,
  prepareLessonForDb,
} from '@/app/api/lessons/utils';
import { syncLessonCreation, syncLessonUpdate } from '@/lib/services/calendar-lesson-sync';
import { queueLessonChangeMail } from '@/lib/notifications/lesson-change-mail';
import { lessonBefore } from '@/app/api/lessons/lesson-status';
import { createLogger } from '@/lib/logger';
import { resolveStudent } from './lesson-edit.helpers';
import { lessonEditableBy } from '@/lib/access/lesson-access';
import { COUNTED_ABSENCE_ADMIN_ONLY, isCountedAbsenceRefusal } from '@/lib/access/billing-access';

const log = createLogger('lesson-edit-actions');

export type LessonFormValues = {
  studentId?: string;
  studentEmail?: string;
  teacherId?: string;
  /** On update, null clears the field; left out, it stays as it is. */
  title?: string | null;
  notes?: string | null;
  scheduledAt: string;
  status?: LessonInput['status'];
  durationMinutes?: number;
  format?: LessonFormat;
  songIds?: string[];
  /** On update: the songs the form was opened with, so that it changes only what was changed in it. */
  openedSongIds?: string[];
};

type LessonActionResult = ({ lessonId: string } | { error: string; ambiguous?: boolean }) & {
  warnings?: LessonSaveWarning[];
};

/** Postgres insufficient_privilege: a row-level security policy refused the write. */
const RLS_VIOLATION = '42501';
const NOT_YOUR_STUDENT = 'You can only schedule lessons with your own students';

const ALLOWED_UPDATE_FIELDS = [
  'title',
  'notes',
  'scheduled_at',
  'status',
  'duration_minutes',
  'format',
];

/** Create a lesson from the form (teacher/admin only; inline shadow create). */
export async function createLessonAction(values: LessonFormValues): Promise<LessonActionResult> {
  const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user) return { error: 'Unauthorized' };
  if (!isAdmin && !isTeacher) return { error: 'Only teachers and admins can create lessons' };

  // lessons.teacher_id / assignments.teacher_id are profiles.id, and the
  // insert policies check the row against current_profile_id(). `user.id`
  // is an auth id, so writing it here fails RLS outright.
  const teacherId = isAdmin && values.teacherId ? values.teacherId : profileId;
  if (!isAdmin && values.teacherId && values.teacherId !== profileId) {
    return { error: 'Teachers can only create lessons for themselves' };
  }

  // A teacher's new student is linked to them before the lesson (an admin's lesson links itself).
  const linkTeacherId = isAdmin ? undefined : profileId;
  const resolved = await resolveStudent(values.studentId, values.studentEmail, linkTeacherId);
  if (!resolved.ok) return { error: resolved.error, ambiguous: resolved.ambiguous };

  const parsed = LessonInputSchema.safeParse({
    student_id: resolved.studentId,
    teacher_id: teacherId,
    title: values.title || undefined,
    notes: values.notes || undefined,
    scheduled_at: values.scheduledAt,
    status: values.status,
    duration_minutes: values.durationMinutes,
    format: values.format,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues.map((i) => i.message).join(', ') };
  }

  const supabase = await createClient();
  // `insertLessonRecord` → `prepareLessonForDb` strips song_ids; songs are linked separately below.
  const { data, error } = await insertLessonRecord(supabase, parsed.data);
  if (error || !data) {
    // The insert policy refuses a student the teacher has no active link with
    // (may_teach_student); such a student is assigned by an admin.
    if (error?.code === RLS_VIOLATION) return { error: NOT_YOUR_STUDENT };
    log.error('Failed to insert lesson', { error });
    return { error: 'Failed to create lesson' };
  }

  const warnings: LessonSaveWarning[] = [];
  if (values.songIds && values.songIds.length > 0) {
    const songs = await addSongsToLesson(supabase, data.id, values.songIds);
    if (songs.error) warnings.push('songs_not_saved');
  }
  const calendar = await syncLessonCreation(supabase, data);
  if (calendar.failed) warnings.push('calendar_not_updated');

  revalidatePath('/dashboard/lessons');
  return { lessonId: data.id as string, ...(warnings.length > 0 && { warnings }) };
}

/** Update an existing lesson from the form (teacher/admin only). */
export async function updateLessonAction(
  lessonId: string,
  values: LessonFormValues
): Promise<LessonActionResult> {
  const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user) return { error: 'Unauthorized' };
  if (!isAdmin && !isTeacher) return { error: 'Only teachers and admins can update lessons' };

  const parsed = LessonInputSchema.partial().safeParse({
    title: values.title,
    notes: values.notes,
    scheduled_at: values.scheduledAt,
    status: values.status,
    duration_minutes: values.durationMinutes,
    format: values.format,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues.map((i) => i.message).join(', ') };
  }

  const supabase = await createClient();
  // RLS refuses another teacher's lesson too; this makes the refusal explicit.
  if (!(await lessonEditableBy(supabase, { profileId, isAdmin, isTeacher }, lessonId))) {
    return { error: 'Lesson not found' };
  }
  const dbData = prepareLessonForDb(parsed.data);
  const updateData = Object.fromEntries(
    Object.entries(dbData).filter(
      ([key, val]) => ALLOWED_UPDATE_FIELDS.includes(key) && val !== undefined
    )
  );

  const before = await lessonBefore(supabase, lessonId);
  const { data, error } = await supabase
    .from('lessons')
    .update(updateData)
    .eq('id', lessonId)
    .select()
    .single();
  if (error || !data) {
    if (error?.code === 'PGRST116') return { error: 'Lesson not found' };
    if (isCountedAbsenceRefusal(error)) return { error: COUNTED_ABSENCE_ADMIN_ONLY };
    log.error('Failed to update lesson', { error });
    return { error: 'Failed to update lesson' };
  }
  await queueLessonChangeMail(data, before);

  const songs = values.songIds
    ? await handleLessonSongsUpdate(supabase, lessonId, values.songIds, values.openedSongIds)
    : {};
  // The form always sends the time, so every saved edit reaches the calendar;
  // syncLessonUpdate also follows a cancellation and a restore.
  const updates = {
    title: (updateData.title as string | null | undefined) ?? undefined,
    scheduled_at: updateData.scheduled_at as string | undefined,
    duration_minutes: updateData.duration_minutes as number | null | undefined,
    notes: updateData.notes as string | null | undefined,
  };
  const previousStatus = updateData.status ? before?.status : undefined;
  const calendar = await syncLessonUpdate(supabase, data, updates, previousStatus);

  revalidatePath('/dashboard/lessons');
  revalidatePath(`/dashboard/lessons/${lessonId}`);
  const unfinished = calendar.failed ? { warnings: ['calendar_not_updated' as const] } : {};
  // The lesson itself is saved; the form stays open, and saving again is safe.
  // Saving again does not repeat a restore in the calendar: the warning goes out now.
  if (songs.error) return { error: songs.error, ...unfinished };
  return { lessonId, ...unfinished };
}
