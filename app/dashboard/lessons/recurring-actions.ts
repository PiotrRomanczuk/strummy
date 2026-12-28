'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { logger } from '@/lib/logger';
import { RecurringLessonInputSchema } from '@/schemas/RecurringLessonSchema';
import type { LessonFormat, LessonStatus } from '@/schemas/LessonSchema';
import { generateRecurringDates } from '@/lib/lessons/recurring-dates';
import { syncLessonCreation } from '@/lib/services/calendar-lesson-sync';

interface RecurringLessonResult {
  created: number;
  lessons: { id: string; scheduled_at: string }[];
}

interface RecurringLessonError {
  error: string;
}

export async function generateRecurringLessons(input: {
  studentId: string;
  dayOfWeek: number;
  time: string;
  weeks: number;
  startDate?: string;
  titleTemplate?: string;
  songIds?: string[];
  durationMinutes?: number;
  format?: LessonFormat;
  notes?: string;
  status?: LessonStatus;
}): Promise<RecurringLessonResult | RecurringLessonError> {
  const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error ?? 'Test accounts cannot create lessons' };

  if (!user || !profileId) return { error: 'Unauthorized' };
  if (!isAdmin && !isTeacher) return { error: 'Only admins and teachers can create lessons' };

  const parsed = RecurringLessonInputSchema.safeParse(input);
  if (!parsed.success) {
    const messages = parsed.error.issues.map((i) => i.message).join(', ');
    return { error: `Validation error: ${messages}` };
  }

  const {
    studentId,
    dayOfWeek,
    time,
    weeks,
    startDate,
    titleTemplate,
    songIds,
    durationMinutes,
    format,
    notes,
    status,
  } = parsed.data;
  const dates = generateRecurringDates({ dayOfWeek, time, weeks, startDate });

  const supabase = await createClient();

  // The pair's last lesson number, for a title with "#{n}"
  const { data: existingLessons } = await supabase
    .from('lessons')
    .select('lesson_teacher_number')
    .eq('teacher_id', profileId)
    .eq('student_id', studentId)
    .order('lesson_teacher_number', { ascending: false })
    .limit(1);

  const baseNumber =
    (existingLessons && existingLessons.length > 0
      ? existingLessons[0].lesson_teacher_number
      : 0) ?? 0;

  // No lesson_teacher_number here: the database numbers the rows, and for that makes two
  // series saved at the same moment wait for each other. When the numbers were sent from
  // here, both took the same ones and the second series was refused.
  const lessonRows = dates.map((scheduledAt, i) => ({
    teacher_id: profileId,
    student_id: studentId,
    scheduled_at: scheduledAt,
    title: titleTemplate ? titleTemplate.replace('#{n}', String(baseNumber + i + 1)) : null,
    status: status ?? ('SCHEDULED' as const),
    duration_minutes: durationMinutes ?? null,
    format: format ?? null,
    notes: notes || null,
  }));

  const { data: inserted, error: insertError } = await supabase
    .from('lessons')
    .insert(lessonRows)
    .select('id, scheduled_at, title, teacher_id, student_id, status, duration_minutes');

  if (insertError) {
    logger.error('[generateRecurringLessons] Insert error:', insertError);
    return { error: insertError.message };
  }

  // Best-effort per-date Google Calendar sync, mirroring single-lesson
  // creation (app/actions/lesson-edit.ts). syncLessonCreation never throws
  // — it logs and no-ops when the teacher has no integration — so a failed
  // sync never rolls back the lessons that were already inserted.
  if (inserted) {
    await Promise.all(
      inserted.map((lesson) =>
        syncLessonCreation(supabase, {
          id: lesson.id,
          title: lesson.title ?? '',
          scheduled_at: lesson.scheduled_at,
          student_id: lesson.student_id,
          teacher_id: lesson.teacher_id,
          status: lesson.status,
          duration_minutes: lesson.duration_minutes,
        })
      )
    );
  }

  // Link songs if provided
  if (songIds && songIds.length > 0 && inserted) {
    const songRows = inserted.flatMap((lesson) =>
      songIds.map((songId) => ({
        lesson_id: lesson.id,
        song_id: songId,
        status: 'to_learn' as const,
      }))
    );

    const { error: songError } = await supabase.from('lesson_songs').insert(songRows);

    if (songError) {
      logger.error('[generateRecurringLessons] Song link error:', songError);
    }
  }

  revalidatePath('/dashboard/lessons');

  return {
    created: inserted?.length ?? 0,
    lessons: (inserted ?? []).map((l) => ({ id: l.id, scheduled_at: l.scheduled_at })),
  };
}
