'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import FormAlert from '@/components/shared/FormAlert';
import { TheoryLessonBar } from './TheoryLessonForm.Bar';
import { TheoryLessonDialogs } from './TheoryLessonForm.Dialogs';
import { TheoryLessonFields, type LessonValues } from './TheoryLessonForm.Fields';
import { TheoryLessonHeader } from './TheoryLessonForm.Header';
import { useTheoryLessonForm } from './useTheoryLessonForm';

interface TheoryLessonFormProps {
  courseId: string;
  courseTitle: string;
  mode: 'create' | 'edit';
  lessonId?: string;
  defaultValues?: LessonValues;
}

/**
 * Design v2 3a: one-page chapter form with counters, Edit / Preview tabs,
 * a sticky action bar (above the bottom nav on phones) and, when editing,
 * a confirmed delete. Keeps the existing create/update actions.
 */
export function TheoryLessonForm({
  courseId,
  courseTitle,
  mode,
  lessonId,
  defaultValues,
}: TheoryLessonFormProps) {
  const router = useRouter();
  const t = useTranslations('Theory');
  const isEdit = mode === 'edit';
  const form = useTheoryLessonForm({ courseId, lessonId, isEdit, defaultValues });
  const [isLeaveOpen, setIsLeaveOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const openDelete = () => setIsDeleteOpen(true);
  const handleCancel = () =>
    isEdit && form.isDirty ? setIsLeaveOpen(true) : router.push(form.backHref);

  return (
    <div className="mx-auto w-full max-w-[640px] px-4 pb-44 pt-6 md:pb-10">
      <TheoryLessonHeader backHref={form.backHref} courseTitle={courseTitle} isEdit={isEdit} />
      <form onSubmit={form.submit} noValidate className="mt-4 space-y-5">
        {form.hasServerError && <FormAlert message={t('lessonFormServerError')} />}
        <TheoryLessonFields
          values={form.values}
          onChange={form.change}
          titleError={form.errors.title}
          excerptError={form.errors.excerpt}
        />
        <TheoryLessonBar
          isEdit={isEdit}
          isSubmitting={form.isSubmitting}
          onCancel={handleCancel}
          onDelete={openDelete}
        />
      </form>
      <TheoryLessonDialogs
        courseId={courseId}
        lessonId={isEdit ? lessonId : undefined}
        title={form.initial.title}
        backHref={form.backHref}
        isLeaveOpen={isLeaveOpen}
        onLeaveOpenChange={setIsLeaveOpen}
        isDeleteOpen={isDeleteOpen}
        onDeleteOpenChange={setIsDeleteOpen}
      />
    </div>
  );
}
