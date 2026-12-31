'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  AVATAR_COLORS,
  type BillingCycle,
  type LessonDayNumber,
  type SkillLevel,
} from '@/schemas/StudentIntakeSchema';
import type { EditableUser, StudentStatus } from './user-edit-form.types';
import type { StudentFieldErrors, StudentFormValues } from './student-fields.shared';
import { studentIntakePayload, validateStudentIntake } from './student-fields.helpers';

const toValues = (user: EditableUser): StudentFormValues => ({
  fullName: user.fullName ?? '',
  instrument: user.instrument ?? 'Guitar',
  skillLevel: (user.skillLevel as SkillLevel) ?? 'beginner',
  startDate: user.startDate ?? '',
  avatarColor: user.avatarColor ?? AVATAR_COLORS[0],
  studentEmail: user.studentEmail ?? '',
  phone: user.phone ?? '',
  parentName: user.parentName ?? '',
  parentEmail: user.parentEmail ?? '',
  lessonDay: (user.lessonDayOfWeek as LessonDayNumber | null) ?? 4,
  // Postgres time comes back as HH:MM:SS; the <input type="time"> wants HH:MM.
  lessonTime: user.lessonTimeLocal?.slice(0, 5) ?? '',
  lessonDuration: user.lessonDurationMinutes ?? 45,
  lessonRate: user.lessonRate != null ? String(user.lessonRate) : '',
  billingCycle: (user.billingCycle as BillingCycle) ?? 'monthly',
  goals: user.goals ?? '',
});

/** State + save logic for the user/student edit form. */
export function useUserEditForm(user: EditableUser, canManageAccount = true) {
  const router = useRouter();
  const t = useTranslations('Users');
  const [values, setValues] = useState<StudentFormValues>(() => toValues(user));
  // What is stored now (the opening values, then each successful save): a field
  // emptied since then is sent as null (cleared).
  const [initial, setInitial] = useState<StudentFormValues>(() => toValues(user));
  const [isAdmin, setIsAdmin] = useState(user.isAdmin);
  const [isTeacher, setIsTeacher] = useState(user.isTeacher);
  const [isStudent, setIsStudent] = useState(user.isStudent);
  const [isActive, setIsActive] = useState(user.isActive);
  const [studentStatus, setStudentStatus] = useState<StudentStatus>(user.studentStatus);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<StudentFieldErrors>({});
  const [saved, setSaved] = useState(false);

  const setField = useCallback(
    <K extends keyof StudentFormValues>(key: K, value: StudentFormValues[K]) => {
      setValues((prev) => ({ ...prev, [key]: value }));
      setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
    },
    []
  );

  /** Name always; level and guardian e-mail only for a student. The account e-mail is not edited here. */
  const validate = useCallback((): StudentFieldErrors => {
    if (isStudent) return validateStudentIntake({ ...values, studentEmail: '' }, t);
    return values.fullName.trim() ? {} : { fullName: t('createFormErrorNameRequired') };
  }, [isStudent, values, t]);

  const save = useCallback(async () => {
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setError(t('createFormErrorFix'));
      setSaved(false);
      return;
    }
    setErrors({});
    setIsSaving(true);
    setError('');
    setSaved(false);
    try {
      const res = await fetch(`/api/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        // A teacher may not send role flags, the account toggle or the rate: the API
        // refuses them (403), and so does the database RPC (#1178).
        body: JSON.stringify({
          full_name: values.fullName.trim(),
          phone: values.phone,
          ...(canManageAccount ? { isAdmin, isTeacher, isStudent, isActive } : {}),
          studentStatus,
          ...(isStudent ? studentIntakePayload(values, canManageAccount, initial) : {}),
        }),
      });
      // The API's own text is English and may name internals: show ours.
      if (!res.ok) throw new Error('save failed');
      // The form stays open after a save: the next clearing compares with what was just saved.
      setInitial(values);
      setSaved(true);
      router.refresh();
    } catch {
      setError(t('editFormErrorSaveFailed'));
    } finally {
      setIsSaving(false);
    }
  }, [
    user.id,
    values,
    initial,
    canManageAccount,
    isAdmin,
    isTeacher,
    isStudent,
    isActive,
    studentStatus,
    router,
    validate,
    t,
  ]);

  return {
    values,
    setField,
    isAdmin,
    setIsAdmin,
    isTeacher,
    setIsTeacher,
    isStudent,
    setIsStudent,
    isActive,
    setIsActive,
    studentStatus,
    setStudentStatus,
    isSaving,
    error,
    errors,
    saved,
    save,
  };
}
