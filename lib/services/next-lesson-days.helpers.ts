import { studioDay } from '@/lib/utils/studio-day';

export type UpcomingLesson = { id: string; student_id: string; scheduled_at: string };

/**
 * The day (`YYYY-MM-DD`) of each student's next lesson, from lessons sorted by
 * date. Homework set on a lesson that is still ahead is due at the one after
 * it: for `openedLessonId`'s student only later lessons count.
 */
export function nextLessonDays(
  lessons: UpcomingLesson[],
  openedLessonId?: string
): Record<string, string> {
  const opened = lessons.find((lesson) => lesson.id === openedLessonId);
  const openedAt = opened ? Date.parse(opened.scheduled_at) : 0;
  const days: Record<string, string> = {};
  for (const lesson of lessons) {
    const at = Date.parse(lesson.scheduled_at);
    if (lesson.student_id === opened?.student_id && at <= openedAt) continue;
    days[lesson.student_id] ??= studioDay(lesson.scheduled_at);
  }
  return days;
}
