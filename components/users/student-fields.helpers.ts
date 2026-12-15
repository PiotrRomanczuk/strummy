import type { StudentFieldErrors, StudentFormValues } from './student-fields.shared';

export const trimmedOrUndefined = (v: string): string | undefined => {
  const t = v.trim();
  return t === '' ? undefined : t;
};

export const rateOrUndefined = (v: string): number | undefined => {
  const t = v.trim();
  if (t === '') return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** Shows a time input value as 24 h "HH:MM" (no AM/PM), e.g. "16:00:00" → "16:00". */
export const formatLessonTime = (v: string): string => {
  const match = /^(\d{2}):(\d{2})/.exec(v);
  return match ? `${match[1]}:${match[2]}` : v;
};

/** Weekday name in the viewer's locale for an ISO weekday (1 = Monday … 7 = Sunday). */
export const lessonDayName = (day: number, locale: string): string =>
  // 2024-01-01 was a Monday, so ISO weekday N is January N 2024.
  new Date(Date.UTC(2024, 0, day)).toLocaleDateString(locale, {
    weekday: 'long',
    timeZone: 'UTC',
  });

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** True for an empty value or something shaped like an e-mail address. */
export const isEmptyOrEmail = (v: string): boolean => !v.trim() || EMAIL_PATTERN.test(v.trim());

/** camelCase intake payload the API schemas accept — shared by create + edit. */
export function studentIntakePayload(v: StudentFormValues) {
  return {
    instrument: trimmedOrUndefined(v.instrument),
    skillLevel: v.skillLevel,
    startDate: trimmedOrUndefined(v.startDate),
    avatarColor: trimmedOrUndefined(v.avatarColor),
    parentName: trimmedOrUndefined(v.parentName),
    parentEmail: trimmedOrUndefined(v.parentEmail),
    lessonDayOfWeek: v.lessonDay,
    lessonTimeLocal: trimmedOrUndefined(v.lessonTime),
    lessonDurationMinutes: v.lessonDuration,
    lessonRate: rateOrUndefined(v.lessonRate),
    billingCycle: v.billingCycle,
    goals: trimmedOrUndefined(v.goals),
  };
}

/** Client-side checks of the "Dodaj ucznia" form; messages come from `Users.createFormError*`. */
export function validateStudentIntake(
  v: StudentFormValues,
  t: (key: string) => string
): StudentFieldErrors {
  const errors: StudentFieldErrors = {};
  if (!v.fullName.trim()) errors.fullName = t('createFormErrorNameRequired');
  if (!v.skillLevel) errors.skillLevel = t('createFormErrorLevelRequired');
  if (!isEmptyOrEmail(v.studentEmail)) errors.studentEmail = t('createFormErrorEmailInvalid');
  if (!isEmptyOrEmail(v.parentEmail)) errors.parentEmail = t('createFormErrorEmailInvalid');
  return errors;
}
