import { toast } from 'sonner';

import type { LessonSaveWarning } from '@/schemas/LessonSchema';

/**
 * The lesson actions answer with fixed English strings (and `Validation.*`
 * keys from the zod schemas). The form shows them in the user's language, so
 * it maps each one to a translation key here — the actions stay untouched.
 */
export type ErrorRef = { namespace: 'Lessons' | 'Validation'; key: string };

const VALIDATION_PREFIX = 'Validation.';
const RECURRING_PREFIX = 'Validation error: ';

const lessons = (key: string): ErrorRef => ({ namespace: 'Lessons', key });

/** Exact server strings → `Lessons.*` key. */
const EXACT: Record<string, string> = {
  Unauthorized: 'errorSessionExpired',
  'You can only schedule lessons with your own students': 'errorOwnStudentsOnly',
  'Teachers can only create lessons for themselves': 'errorOwnStudentsOnly',
  'Lesson not found': 'errorLessonNotFound',
  'Could not save the songs of the lesson': 'errorSongsNotSaved',
  'Only an admin can count a missed lesson': 'errorCountedAbsence',
  'Select a student or enter an email': 'errorChooseStudent',
  'Could not look up the student — try again': 'errorStudentLookup',
  'This action is not available on test accounts': 'errorTestAccount',
};

const TEACHER_ONLY = /^Only (teachers and admins|admins and teachers) can /;
const NOT_A_STUDENT = /^That email belongs to an account that is not a student/;

/** Maps one server message to the translation keys that should be shown. */
export const lessonErrorRefs = (message: string): ErrorRef[] => {
  const text = message.startsWith(RECURRING_PREFIX)
    ? message.slice(RECURRING_PREFIX.length)
    : message;

  if (text.startsWith(VALIDATION_PREFIX)) {
    return text
      .split(', ')
      .filter((part) => part.startsWith(VALIDATION_PREFIX))
      .map((part) => ({ namespace: 'Validation', key: part.slice(VALIDATION_PREFIX.length) }));
  }
  if (EXACT[text]) return [lessons(EXACT[text])];
  if (TEACHER_ONLY.test(text)) return [lessons('errorTeacherOnly')];
  if (NOT_A_STUDENT.test(text)) return [lessons('errorEmailNotStudent')];
  // Anything else (a database message, a failed insert) is not shown raw.
  return [lessons('errorSaveFailed')];
};

const WARNING_KEYS = {
  songs_not_saved: 'warningSongsNotSaved',
  calendar_not_updated: 'warningCalendarNotUpdated',
} as const;

const SERIES_WARNING_KEYS = {
  songs_not_saved: 'warningSeriesSongsNotSaved',
  calendar_not_updated: 'warningSeriesCalendarNotUpdated',
} as const;

type WarningKey = (typeof WARNING_KEYS | typeof SERIES_WARNING_KEYS)[LessonSaveWarning];

/** One toast per thing a saved lesson, or a weekly series of them, could not do. */
export function showLessonSaveWarnings(
  warnings: LessonSaveWarning[] | undefined,
  t: (key: WarningKey) => string,
  isSeries = false
) {
  const keys = isSeries ? SERIES_WARNING_KEYS : WARNING_KEYS;
  warnings?.forEach((warning) => toast.warning(t(keys[warning]), { duration: 10_000 }));
}
