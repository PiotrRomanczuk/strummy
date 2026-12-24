'use client';

import { useCallback, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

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
export function useCreateStudentForm() {
  const router = useRouter();
  const t = useTranslations('Users');
  const [values, setValues] = useState<StudentFormValues>(DEFAULT_VALUES);
  const [errors, setErrors] = useState<StudentFieldErrors>({});
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();
  /** Id of a student that was saved but whose invite e-mail did not go out. */
  const [inviteFailedFor, setInviteFailedFor] = useState<string | null>(null);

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
      ...studentIntakePayload(v),
    }),
    []
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      // Already saved: a second submit would create a duplicate student.
      if (inviteFailedFor) return;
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
            inviteSent?: boolean;
            linkError?: string;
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
          // The student exists either way; a failed invite must not look like
          // a sent one. Stay here and offer a retry (InviteFailed panel).
          if (values.studentEmail.trim() && body.inviteSent === false && body.id) {
            setInviteFailedFor(body.id);
            return;
          }
          router.push(`/dashboard/users/${body.id}`);
        } catch {
          // The API's own text is English and not for display; show the Polish one.
          setError(t('createFormErrorSaveFailed'));
        }
      });
    },
    [values, buildPayload, router, inviteFailedFor, t]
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
    inviteFailedFor,
  };
}
