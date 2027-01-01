/** The CHECK on `lessons.duration_minutes` allows 15–180 whole minutes. */
export const MIN_LESSON_MINUTES = 15;
export const MAX_LESSON_MINUTES = 180;

/**
 * A known length brought into the allowed range, for a source whose lesson
 * must be stored whatever its length (a booking, a recording).
 */
export function clampLessonMinutes(minutes: number): number {
  return Math.min(MAX_LESSON_MINUTES, Math.max(MIN_LESSON_MINUTES, Math.round(minutes)));
}
