import { Lesson, LessonInput } from '@/schemas/LessonSchema';

// Helper types for query building
type SupabaseClientType = Awaited<
  ReturnType<typeof import('../../../lib/supabase/server').createClient>
>;

export { handleLessonSongsUpdate, addSongsToLesson } from './lesson-songs';

export async function calculateNextLessonNumber(
  supabase: SupabaseClientType,
  teacherId: string,
  studentId: string
): Promise<number> {
  const { data: maxLesson } = await supabase
    .from('lessons')
    .select('lesson_teacher_number')
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .order('lesson_teacher_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  return (maxLesson?.lesson_teacher_number || 0) + 1;
}

export async function insertLessonRecord(
  supabase: SupabaseClientType,
  lessonData: Partial<LessonInput>
) {
  const dbData = prepareLessonForDb(lessonData);

  // Note: lesson_teacher_number is auto-set by database trigger (set_lesson_numbers)
  // Do NOT manually set it here as it will conflict with the trigger

  return await supabase.from('lessons').insert(dbData).select().single();
}

/**
 * Transforms DB lesson data to match frontend schema
 * Maps scheduled_at -> date + start_time
 */
export function transformLessonData(lesson: Lesson & { scheduled_at?: string }) {
  const transformed = { ...lesson };

  // If we have scheduled_at but missing date/start_time (which are virtual/derived),
  // populate them from scheduled_at
  if (lesson.scheduled_at && (!lesson.date || !lesson.start_time)) {
    const dateObj = new Date(lesson.scheduled_at);

    // Format date as YYYY-MM-DD
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    transformed.date = `${year}-${month}-${day}`;

    // Format time as HH:MM
    const hours = String(dateObj.getHours()).padStart(2, '0');
    const minutes = String(dateObj.getMinutes()).padStart(2, '0');
    transformed.start_time = `${hours}:${minutes}`;
  }

  return transformed;
}

/**
 * Prepares frontend lesson input for DB insertion
 * Maps date + start_time -> scheduled_at
 */
export function prepareLessonForDb(lessonData: Partial<LessonInput>) {
  const dbData: Record<string, unknown> = { ...lessonData };

  // Combine date and start_time into scheduled_at (if date is provided)
  if (lessonData.date) {
    const timeStr = lessonData.start_time || '00:00';
    // Create date object from date and time strings
    // We use a simple string concatenation and let Date parse it
    // This assumes the input date/time are "local" to the user/server context
    const dateTimeStr = `${lessonData.date}T${timeStr}:00`;
    dbData.scheduled_at = new Date(dateTimeStr).toISOString();
  }

  // Remove virtual fields that don't exist in DB
  delete dbData.date;
  delete dbData.start_time;
  delete dbData.time;

  // Remove song_ids if it exists (should be handled separately)
  delete dbData.song_ids;

  // Remove auto-generated fields that are set by database triggers
  // lesson_number is auto-set by set_lesson_number() trigger
  delete dbData.lesson_number;
  delete dbData.lesson_teacher_number;

  // Remove fields that don't exist in the actual database schema
  delete dbData.creator_user_id;

  // Filter out undefined values to prevent Supabase JSONB operator errors
  Object.keys(dbData).forEach((key) => {
    if (dbData[key] === undefined) {
      delete dbData[key];
    }
  });

  return dbData;
}
