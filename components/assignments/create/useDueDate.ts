import { useState } from 'react';

/**
 * The due date of the homework form. Until the teacher picks or clears it, it
 * is the day of the next lesson; for several students the earliest one, so
 * nobody comes to a lesson before the homework is due. Edit passes the stored
 * date (or '') and gets no suggestion.
 */
export function useDueDate(
  stored: string | undefined,
  nextLessonDays: Record<string, string>,
  studentIds: string[]
) {
  const [picked, setDueDate] = useState(stored);
  const days = studentIds.map((id) => nextLessonDays[id]).filter(Boolean);
  const suggested = days.sort()[0] ?? '';
  return {
    dueDate: picked ?? suggested,
    isSuggested: picked === undefined && Boolean(suggested),
    setDueDate,
  };
}
