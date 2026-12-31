import { IntakeEmailSchema, MAX_LESSON_RATE } from '@/schemas/StudentIntakeSchema';

import type { StudentFieldErrors, StudentFormValues } from './student-fields.shared';

export const trimmedOrUndefined = (v: string): string | undefined => {
  const t = v.trim();
  return t === '' ? undefined : t;
};

/**
 * "120", "120,50", "1 200 zł" → zł. Undefined when the field is empty or the
 * text is not an amount: `validateStudentIntake` stops the form then, because a
 * dropped rate would sell the next package at the list price.
 */
export const rateOrUndefined = (v: string): number | undefined => {
  const amount = v.replace(/\s|zł/gi, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) return undefined;
  const rate = Number(amount);
  return rate <= MAX_LESSON_RATE ? rate : undefined;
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

/** True for an empty value or an address the API accepts. */
export const isEmptyOrEmail = (v: string): boolean =>
  !v.trim() || IntakeEmailSchema.safeParse(v).success;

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
 * (create) an empty field is simply left out. Without `canSetRate` the rate and
 * its cycle are not sent: the API takes them only from an admin.
 */
export function studentIntakePayload(
  v: StudentFormValues,
  canSetRate: boolean,
  initial?: StudentFormValues
) {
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
    ...(canSetRate
      ? {
          lessonRate: rateOrCleared(v.lessonRate, initial?.lessonRate),
          billingCycle: v.billingCycle,
        }
      : {}),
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
  if (v.lessonRate.trim() && rateOrUndefined(v.lessonRate) === undefined) {
    errors.lessonRate = t('fieldsBillingRateInvalid');
  }
  return errors;
}
