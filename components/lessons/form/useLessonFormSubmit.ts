'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { createLessonAction, updateLessonAction } from '@/app/actions/lesson-edit';
import type { LessonFormValues } from '@/app/actions/lesson-edit';
import type { LessonFormat } from '@/schemas/LessonSchema';
import { generateRecurringLessons } from '@/app/dashboard/lessons/recurring-actions';
import { useLessonErrorText } from './useLessonErrorText';
import { showLessonSaveWarnings } from './lesson-form-errors.helpers';

type SubmitArgs = {
  mode: 'create' | 'edit';
  initialLessonId?: string;
  isNewStudent: boolean;
  studentId: string;
  studentEmail: string;
  title: string;
  notes: string;
  scheduledLocal: string;
  status: string;
  durationMinutes: number;
  format: LessonFormat;
  songIds: string[];
  /** The songs the edit form was opened with. */
  openedSongIds?: string[];
  repeatWeekly: boolean;
  repeatWeeks: number;
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A lost connection rejects the call instead of answering it. Uncaught, the form
 * stayed on "Saving…" for good. The text is not shown: useLessonErrorText turns
 * anything it does not know into "could not save".
 */
const noAnswer = () => ({ error: 'no answer from the server' });

/** LES-3: create-mode "repeat weekly" branches into generateRecurringLessons
 * instead of a single createLessonAction call — everything else (edit mode,
 * one-off create) is unchanged from before this option existed. */
export function useLessonFormSubmit({
  mode,
  initialLessonId,
  isNewStudent,
  studentId,
  studentEmail,
  title,
  notes,
  scheduledLocal,
  status,
  durationMinutes,
  format,
  songIds,
  openedSongIds,
  repeatWeekly,
  repeatWeeks,
}: SubmitArgs) {
  const router = useRouter();
  const t = useTranslations('Lessons');
  const errorText = useLessonErrorText();
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (isSaving) return;
      setError('');

      // Date and Time are separate inputs, so a half-filled pair ("2026-04-30T")
      // is truthy but not a date — `toISOString()` below would throw on it.
      if (!scheduledLocal || Number.isNaN(new Date(scheduledLocal).getTime())) {
        setError(t('errorPickDateTime'));
        return;
      }
      const titleText = title.trim() || undefined;
      const notesText = notes.trim() || undefined;
      // Left out, the saved text would stay: an emptied field is cleared with null.
      const empty = mode === 'edit' ? null : undefined;
      const values: LessonFormValues = {
        studentId: isNewStudent || !studentId ? undefined : studentId,
        studentEmail: isNewStudent ? studentEmail : undefined,
        title: titleText ?? empty,
        notes: notesText ?? empty,
        scheduledAt: new Date(scheduledLocal).toISOString(),
        status: status as LessonFormValues['status'],
        durationMinutes,
        format,
        songIds,
        openedSongIds,
      };

      if (mode === 'create' && !values.studentId && !values.studentEmail) {
        setError(t('errorChooseStudent'));
        return;
      }
      if (mode === 'create' && repeatWeekly && !values.studentId) {
        setError(t('errorRepeatNeedsStudent'));
        return;
      }

      setIsSaving(true);

      if (mode === 'create' && repeatWeekly && values.studentId) {
        const scheduledDate = new Date(scheduledLocal);
        const recurringResult = await generateRecurringLessons({
          studentId: values.studentId,
          dayOfWeek: scheduledDate.getDay(),
          time: `${pad(scheduledDate.getHours())}:${pad(scheduledDate.getMinutes())}`,
          weeks: repeatWeeks,
          startDate: values.scheduledAt,
          titleTemplate: titleText,
          songIds,
          // Every lesson in the series inherits what the teacher filled in.
          durationMinutes: values.durationMinutes,
          format: values.format,
          notes: notesText,
          status: values.status,
        }).catch(noAnswer);
        setIsSaving(false);

        if ('error' in recurringResult) {
          setError(errorText(recurringResult.error));
          return;
        }
        showLessonSaveWarnings(recurringResult.warnings, t, true);
        router.push('/dashboard/lessons');
        router.refresh();
        return;
      }

      const result = await (
        mode === 'edit' && initialLessonId
          ? updateLessonAction(initialLessonId, values)
          : createLessonAction(values)
      ).catch(noAnswer);
      setIsSaving(false);

      // Also next to an error: the lesson is saved, but its songs are not.
      if ('warnings' in result) showLessonSaveWarnings(result.warnings, t);
      if ('error' in result) {
        setError(errorText(result.error));
        return;
      }
      router.push(`/dashboard/lessons/${result.lessonId}`);
      router.refresh();
    },
    [
      isSaving,
      scheduledLocal,
      isNewStudent,
      studentId,
      studentEmail,
      title,
      notes,
      status,
      durationMinutes,
      format,
      songIds,
      openedSongIds,
      mode,
      initialLessonId,
      router,
      repeatWeekly,
      repeatWeeks,
      t,
      errorText,
    ]
  );

  return { error, isSaving, handleSubmit };
}
