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

/**
 * A text value for the API: the trimmed text, `null` when the field had a value
 * and was cleared (edit only — `initial` is the value the form opened with), or
 * `undefined` (leave the stored value alone, and nothing to store on create).
 */
export const trimmedOrCleared = (v: string, initial?: string): string | null | undefined => {
  const t = v.trim();
  if (t !== '') return t;
  return initial !== undefined && initial.trim() !== '' ? null : undefined;
};

export const rateOrCleared = (v: string, initial?: string): number | null | undefined => {
  const rate = rateOrUndefined(v);
  if (rate !== undefined) return rate;
  return v.trim() === '' && initial !== undefined && initial.trim() !== '' ? null : undefined;
};

/**
 * camelCase intake payload the API schemas accept — shared by create + edit.
 * Pass `initial` (the values the form opened with) on edit so a field that was
 * filled and has been emptied is sent as `null` and gets cleared; without it
 * (create) an empty field is simply left out.
 */
export function studentIntakePayload(v: StudentFormValues, initial?: StudentFormValues) {
  return {
    instrument: trimmedOrCleared(v.instrument, initial?.instrument),
    skillLevel: v.skillLevel,
    startDate: trimmedOrCleared(v.startDate, initial?.startDate),
    avatarColor: trimmedOrCleared(v.avatarColor, initial?.avatarColor),
    parentName: trimmedOrCleared(v.parentName, initial?.parentName),
    parentEmail: trimmedOrCleared(v.parentEmail, initial?.parentEmail),
    lessonDayOfWeek: v.lessonDay,
    lessonTimeLocal: trimmedOrCleared(v.lessonTime, initial?.lessonTime),
    lessonDurationMinutes: v.lessonDuration,
    lessonRate: rateOrCleared(v.lessonRate, initial?.lessonRate),
    billingCycle: v.billingCycle,
    goals: trimmedOrCleared(v.goals, initial?.goals),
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
