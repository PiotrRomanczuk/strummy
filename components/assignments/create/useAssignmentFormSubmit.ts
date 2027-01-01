'use client';

import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { updateAssignmentAction, type AssignmentFormValues } from '@/app/actions/assignment-edit';
import { saveAssignmentAsTemplate } from '@/app/actions/assignment-templates';
import {
  sanitizeChecklist,
  type ChecklistItem,
  type SubmissionType,
} from '@/schemas/AssignmentSchema';

import { borrowedTitle, sendToStudents, type HomeworkLesson } from './assignment-submit.helpers';

type FieldErrors = { student?: string; title?: string; hasEmptyStep?: boolean };

type SubmitArgs = {
  mode: 'create' | 'edit';
  initialAssignmentId?: string;
  /** Create sends one assignment per student; edit carries exactly one. */
  studentIds: string[];
  lesson?: HomeworkLesson;
  title: string;
  /** Used for the title when none is typed — the song's title. */
  fallbackTitle: string;
  description: string;
  dueDate: string;
  songId: string;
  checklist: ChecklistItem[];
  chordIds: string[];
  dailyTargetMinutes: number | null;
  submissionType: SubmissionType;
  alsoSaveAsTemplate?: boolean;
  /** Students who have the homework now: drop them from the selection. */
  onSent: (studentIds: string[]) => void;
  /** The form is on the homework list, where a batch returns to: it stays mounted. */
  isOnList?: boolean;
  /** Gets the focus when there is neither a song nor a task; the forms start with different ones. */
  emptyFieldId?: string;
};

export function useAssignmentFormSubmit({
  mode,
  initialAssignmentId,
  studentIds,
  lesson,
  title,
  fallbackTitle,
  description,
  dueDate,
  songId,
  checklist,
  chordIds,
  dailyTargetMinutes,
  submissionType,
  alsoSaveAsTemplate,
  onSent,
  isOnList = false,
  emptyFieldId = 'assignment-notes',
}: SubmitArgs) {
  const router = useRouter();
  const tError = useTranslations('Assignments.actionErrors');
  const t = useTranslations('Assignments');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  // The title field is folded away: without one, use the song, then the brief.
  const resolvedTitle = title.trim() || borrowedTitle(fallbackTitle || description);
  const [isSaving, setIsSaving] = useState(false);

  const clearFieldError = useCallback((field: 'student' | 'title' | 'hasEmptyStep') => {
    setFieldErrors((f) => ({ ...f, [field]: undefined }));
  }, []);

  const handleSubmit = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (isSaving) return;
      setError('');

      // Validate every field at once, attach errors to the fields themselves,
      // and move focus to the first invalid one.
      const errs: FieldErrors = {};
      if (mode === 'create' && studentIds.length === 0) errs.student = t('validationStudent');
      if (!resolvedTitle) errs.title = t('validationSongOrTask');
      const emptyStep = checklist.find((item) => !item.text.trim());
      if (emptyStep) errs.hasEmptyStep = true;
      // Rendered at once: an error unfolds its section, and hidden fields take no focus.
      flushSync(() => setFieldErrors(errs));
      if (errs.student || errs.title || emptyStep) {
        const firstInvalid = errs.student
          ? 'assignment-student'
          : errs.title
            ? emptyFieldId
            : `step-${emptyStep?.id}`;
        // By id within this form; ids of steps are not safe in a `#…` selector.
        const field = event.currentTarget.querySelector<HTMLElement>(`[id="${firstInvalid}"]`);
        field?.focus();
        // Focus alone leaves a field behind the bar at the bottom of a phone.
        field?.scrollIntoView({ block: 'center' });
        return;
      }

      const base: Omit<AssignmentFormValues, 'studentId'> = {
        title: resolvedTitle,
        description: description.trim() || undefined,
        dueDate: dueDate || undefined,
        songId: songId || null,
        checklist: sanitizeChecklist(checklist),
        chordDrillChordIds: chordIds,
        dailyTargetMinutes,
        submissionType,
      };

      // On success the form stays locked while the next page loads: a second
      // click in that moment used to send the same homework again.
      setIsSaving(true);
      if (mode === 'edit' && initialAssignmentId) {
        const values = { ...base, studentId: studentIds[0] ?? '' };
        const updated = await updateAssignmentAction(initialAssignmentId, values).catch(() => null);
        if (!updated || 'error' in updated) {
          setIsSaving(false);
          return setError(tError(updated?.error ?? 'failed'));
        }
        router.push(`/dashboard/assignments/${updated.assignmentId}`);
        router.refresh();
        return;
      }

      const { sent, error: sendError } = await sendToStudents(base, studentIds, lesson);
      if (sent.length > 0) onSent(sent.map((item) => item.studentId));
      if (sendError) {
        const partly =
          sent.length > 0 ? ` ${t('createFormPartlySent', { count: sent.length })}` : '';
        setIsSaving(false);
        return setError(`${tError(sendError)}${partly}`);
      }
      const result = { assignmentId: sent[0].assignmentId };

      // Best-effort: copy the just-created assignment into a reusable template.
      // A template-save failure must not block navigation — the assignment is
      // the primary artifact (mirrors the notification-on-create policy).
      if (mode === 'create' && alsoSaveAsTemplate) {
        // A refusal comes back as { error }, a network failure as a rejection;
        // the assignment stands either way.
        await saveAssignmentAsTemplate(result.assignmentId).catch(() => undefined);
      }

      const isBatch = sent.length > 1;
      router.push(
        isBatch ? '/dashboard/assignments' : `/dashboard/assignments/${result.assignmentId}`
      );
      router.refresh();
      if (isBatch && isOnList) setIsSaving(false);
    },
    [
      isSaving,
      mode,
      studentIds,
      lesson,
      resolvedTitle,
      description,
      dueDate,
      songId,
      checklist,
      chordIds,
      dailyTargetMinutes,
      submissionType,
      alsoSaveAsTemplate,
      onSent,
      isOnList,
      emptyFieldId,
      initialAssignmentId,
      router,
      tError,
      t,
    ]
  );

  return { error, fieldErrors, isSaving, handleSubmit, clearFieldError };
}
