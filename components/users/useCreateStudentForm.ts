'use client';

import { useCallback, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { AVATAR_COLORS } from '@/schemas/StudentIntakeSchema';
import type {
  SetStudentField,
  StudentFieldErrors,
  StudentFormValues,
} from './student-fields.shared';
import {
  studentIntakePayload,
  trimmedOrUndefined,
  validateStudentIntake,
} from './student-fields.helpers';

const DEFAULT_VALUES: StudentFormValues = {
  fullName: '',
  instrument: 'Guitar',
  skillLevel: 'beginner',
  startDate: '',
  avatarColor: AVATAR_COLORS[0],
  studentEmail: '',
  phone: '',
  parentName: '',
  parentEmail: '',
  lessonDay: 4, // Thursday (ISO 8601)
  lessonTime: '',
  lessonDuration: 45,
  lessonRate: '',
  billingCycle: 'monthly',
  goals: '',
};

/** Owns the full "Add student" form state, validation, and submit. */
export function useCreateStudentForm(canSetRate: boolean) {
  const router = useRouter();
  const t = useTranslations('Users');
  const [values, setValues] = useState<StudentFormValues>(DEFAULT_VALUES);
  const [errors, setErrors] = useState<StudentFieldErrors>({});
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const setField: SetStudentField = useCallback((key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  }, []);

  const buildPayload = useCallback(
    (v: StudentFormValues) => ({
      email: '',
      full_name: v.fullName.trim(),
      inviteEmail: trimmedOrUndefined(v.studentEmail),
      phone: trimmedOrUndefined(v.phone),
      isStudent: true,
      isShadow: true,
      ...studentIntakePayload(v, canSetRate),
    }),
    [canSetRate]
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const nextErrors = validateStudentIntake(values, t);
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        setError(t('createFormErrorFix'));
        return;
      }
      setError('');
      startTransition(async () => {
        try {
          const res = await fetch('/api/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildPayload(values)),
          });
          const body = (await res.json()) as {
            id?: string;
            error?: string;
            linkError?: string;
            possibleDuplicate?: { fullName: string; sameBy: 'name' | 'phone' } | null;
          };
          // Someone already has this address: another card for it could not be claimed.
          if (res.status === 409) {
            setErrors({ studentEmail: t('createFormErrorEmailTaken') });
            setError(t('createFormErrorFix'));
            return;
          }
          if (!res.ok) throw new Error(body.error ?? 'create failed');
          // Created but not linked: the teacher could not open the profile.
          if (body.linkError) throw new Error(body.linkError);
          if (body.possibleDuplicate) {
            const { fullName, sameBy } = body.possibleDuplicate;
            const key = sameBy === 'phone' ? 'createFormSamePhone' : 'createFormSameName';
            toast.warning(t(key, { name: fullName }), { duration: 10_000 });
          }
          router.push(`/dashboard/users/${body.id}`);
        } catch {
          // The API's own text is English and not for display; show the Polish one.
          setError(t('createFormErrorSaveFailed'));
        }
      });
    },
    [values, buildPayload, router, t]
  );

  const previewName = useMemo(() => values.fullName.trim(), [values.fullName]);

  return {
    values,
    errors,
    error,
    isPending,
    setField,
    handleSubmit,
    previewName,
  };
}
