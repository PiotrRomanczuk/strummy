'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { createTheoryLesson, updateTheoryLesson } from '@/app/dashboard/theory/actions';
import type { LessonValues } from './TheoryLessonForm.Fields';
import { validateLesson, type LessonErrors } from './theory-lesson-form.helpers';

interface Options {
  courseId: string;
  lessonId?: string;
  isEdit: boolean;
  defaultValues?: LessonValues;
}

const EMPTY_LESSON: LessonValues = { title: '', content: '', excerpt: '', is_published: false };

function useLeaveWarning(isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isActive]);
}

/** State, validation and submit of the chapter form (create or edit). */
export function useTheoryLessonForm({ courseId, lessonId, isEdit, defaultValues }: Options) {
  const router = useRouter();
  const t = useTranslations('Theory');
  const [initial] = useState<LessonValues>(() => ({ ...EMPTY_LESSON, ...defaultValues }));
  const [values, setValues] = useState<LessonValues>(initial);
  const [errors, setErrors] = useState<LessonErrors>({});
  const [hasServerError, setHasServerError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const backHref = `/dashboard/theory/${courseId}`;
  const isDirty = JSON.stringify(values) !== JSON.stringify(initial);
  useLeaveWarning(isDirty && !isSubmitting);

  const change = (next: LessonValues) => {
    setValues(next);
    setErrors({});
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasServerError(false);
    const found = validateLesson(values, t);
    setErrors(found);
    if (found.title || found.excerpt) return;
    setIsSubmitting(true);

    const input = { ...values, excerpt: values.excerpt || undefined };
    const save = isEdit
      ? updateTheoryLesson(lessonId!, courseId, input)
      : createTheoryLesson(courseId, input);
    // A lost connection rejects the call: the same as a refusal, so the form unlocks.
    const result = await save.catch(() => ({ success: false as const }));
    if (!result.success) {
      setIsSubmitting(false);
      setHasServerError(true);
      return;
    }
    toast.success(isEdit ? t('lessonFormUpdatedToast') : t('lessonFormCreatedToast'));
    router.push(`${backHref}/${'lessonId' in result ? result.lessonId : lessonId}`);
  };

  return {
    initial,
    values,
    change,
    errors,
    hasServerError,
    isSubmitting,
    isDirty,
    backHref,
    submit,
  };
}
