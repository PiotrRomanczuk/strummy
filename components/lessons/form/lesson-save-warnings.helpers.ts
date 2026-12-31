import { toast } from 'sonner';

import type { LessonSaveWarning } from '@/schemas/LessonSaveWarning';

const WARNING_KEYS = {
  songs_not_saved: 'warningSongsNotSaved',
  calendar_not_updated: 'warningCalendarNotUpdated',
} as const;

/** One toast per thing a saved lesson could not do. */
export function showLessonSaveWarnings(
  warnings: LessonSaveWarning[] | undefined,
  t: (key: (typeof WARNING_KEYS)[LessonSaveWarning]) => string
) {
  warnings?.forEach((warning) => toast.warning(t(WARNING_KEYS[warning]), { duration: 10_000 }));
}
