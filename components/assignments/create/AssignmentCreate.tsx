'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { AssignmentAI } from '@/components/assignments/form/AssignmentAI';
import type { AssignmentTemplateRow } from '@/lib/services/assignment-template-queries';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import { SHOW_AI_FEATURES, SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import { blankStepIds, type ChecklistItem, type SubmissionType } from '@/schemas/AssignmentSchema';

import { lowestLevel, timeUntilDue } from './assignment-ai.helpers';
import { AssignmentCreateBar } from './AssignmentCreate.Bar';
import { AssignmentCreateDailyTarget } from './extras/AssignmentCreate.DailyTarget';
import { AssignmentCreateExtras } from './extras/AssignmentCreate.Extras';
import {
  AssignmentDueField,
  AssignmentSongField,
  AssignmentTaskField,
} from './AssignmentCreate.Fields';
import { AssignmentCreateHeader } from './AssignmentCreate.Header';
import { AssignmentCreatePreview } from './extras/AssignmentCreate.Preview';
import { AssignmentCreateStudents } from './AssignmentCreate.Students';
import { AssignmentSubmissionTypeToggle } from './extras/AssignmentCreate.SubmissionType';
import type { HomeworkLesson } from './assignment-submit.helpers';
import { useAssignmentFormSubmit } from './useAssignmentFormSubmit';
import { useDueDate } from './useDueDate';

const toDateInput = (iso: string | null): string => (iso ? iso.slice(0, 10) : '');

type Props = {
  mode: 'create' | 'edit';
  students: StudentOption[];
  songs: SongOption[];
  templates?: AssignmentTemplateRow[];
  /** Create-mode prefill. */
  defaultStudentId?: string;
  /** Opened from a lesson: its student is preselected, their homework stays on it. */
  lesson?: HomeworkLesson;
  /** Create: the day of each student's next lesson, suggested as the due date. */
  nextLessonDays?: Record<string, string>;
  initial?: {
    assignmentId: string;
    studentId: string;
    title: string;
    description: string | null;
    dueDate: string | null;
    songId: string | null;
    checklist?: ChecklistItem[];
    chordIds?: string[];
    dailyTargetMinutes?: number | null;
    submissionType?: SubmissionType;
  };
};

/** On a phone the bar covers the bottom of the screen: a focused field stops above it. */
const FORM_CLASS =
  'flex flex-col gap-6 max-md:[&_button]:scroll-mb-40 max-md:[&_input]:scroll-mb-40 max-md:[&_textarea]:scroll-mb-40';

/**
 * New or edited homework: plain fields one under another (student, what to do,
 * song, due date), the rest folded, sending at the end. Edit has no student
 * field. The preview, target and proof come only with `SHOW_ASSIGNMENT_EXTRAS`.
 */
export const AssignmentCreate = ({
  mode,
  students,
  songs,
  templates,
  defaultStudentId,
  lesson,
  nextLessonDays = {},
  initial,
}: Props) => {
  const t = useTranslations('Assignments');
  const firstStudent = initial?.studentId ?? lesson?.studentId ?? defaultStudentId;
  const [studentIds, setStudentIds] = useState<string[]>(firstStudent ? [firstStudent] : []);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const { dueDate, isSuggested, setDueDate } = useDueDate(
    initial && toDateInput(initial.dueDate),
    nextLessonDays,
    studentIds
  );
  const [songId, setSongId] = useState(initial?.songId ?? '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(initial?.checklist ?? []);
  const [chordIds, setChordIds] = useState<string[]>(initial?.chordIds ?? []);
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState<number | null>(
    initial?.dailyTargetMinutes ?? null
  );
  const [submissionType, setSubmissionType] = useState<SubmissionType>(
    initial?.submissionType ?? 'self_report'
  );
  const [alsoSaveAsTemplate, setAlsoSaveAsTemplate] = useState(false);
  const selectedSong = songs.find((song) => song.id === songId);

  const { error, fieldErrors, isSaving, handleSubmit, clearFieldError } = useAssignmentFormSubmit({
    mode,
    initialAssignmentId: initial?.assignmentId,
    studentIds,
    lesson,
    title,
    fallbackTitle: selectedSong?.title ?? '',
    description,
    dueDate,
    songId,
    checklist,
    chordIds,
    dailyTargetMinutes,
    submissionType,
    alsoSaveAsTemplate,
    onSent: (sent) => {
      setStudentIds((ids) => ids.filter((id) => !sent.includes(id)));
      // Whoever is left gets the date the others got, not their own next lesson.
      setDueDate(dueDate);
    },
  });

  const toggleStudent = (id: string) => {
    setStudentIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
    if (fieldErrors.student) clearFieldError('student');
  };
  const firstName = students.find((stu) => stu.id === studentIds[0])?.name ?? '';
  const invalidStepIds = fieldErrors.hasEmptyStep ? blankStepIds(checklist) : [];
  const changeChecklist = (items: ChecklistItem[]) => {
    setChecklist(items);
    if (fieldErrors.hasEmptyStep) clearFieldError('hasEmptyStep');
  };

  /** A song or a description: either one settles the missing title. */
  const withTitleFixed = (set: (v: string) => void) => (v: string) => {
    set(v);
    if (fieldErrors.title) clearFieldError('title');
  };
  const backHref = initial
    ? `/dashboard/assignments/${initial.assignmentId}`
    : '/dashboard/assignments';

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-6 md:px-8 md:pt-7 md:pb-16">
      <AssignmentCreateHeader
        mode={mode}
        backHref={backHref}
        backLabel={initial ? (selectedSong?.title ?? initial.title) : t('createFormCrumb')}
        studentName={mode === 'edit' ? firstName : undefined}
      />

      <form onSubmit={handleSubmit} noValidate className={FORM_CLASS}>
        {mode === 'create' && (
          <AssignmentCreateStudents
            students={students}
            selectedIds={studentIds}
            isPreselected={Boolean(firstStudent)}
            error={fieldErrors.student}
            onToggle={toggleStudent}
          />
        )}
        <AssignmentTaskField
          value={description}
          error={fieldErrors.title}
          onChange={withTitleFixed(setDescription)}
          extra={
            SHOW_AI_FEATURES && (
              <div data-testid="assignment-notes-ai">
                <AssignmentAI
                  studentName={firstName}
                  studentId={studentIds[0]}
                  studentLevel={lowestLevel(
                    studentIds.map((id) => students.find((stu) => stu.id === id)?.level)
                  )}
                  recentSongs={selectedSong ? [selectedSong.title] : []}
                  focusArea={title || selectedSong?.title || ''}
                  duration={timeUntilDue(dueDate)}
                  onAssignmentGenerated={setDescription}
                  disabled={isSaving}
                />
              </div>
            )
          }
        />
        <AssignmentSongField
          songs={songs}
          songId={songId}
          hasError={Boolean(fieldErrors.title)}
          onChange={withTitleFixed(setSongId)}
        />
        <AssignmentDueField
          value={dueDate}
          isNextLesson={isSuggested}
          studentCount={studentIds.length}
          onChange={setDueDate}
        />

        {SHOW_ASSIGNMENT_EXTRAS && (
          <>
            <AssignmentCreateDailyTarget
              value={dailyTargetMinutes}
              onChange={setDailyTargetMinutes}
            />
            <AssignmentSubmissionTypeToggle
              value={submissionType}
              onChange={setSubmissionType}
              disabled={isSaving}
            />
          </>
        )}

        <AssignmentCreateExtras
          mode={mode}
          title={title}
          titlePlaceholder={selectedSong?.title ?? t('createFormTitlePlaceholder')}
          checklist={checklist}
          invalidStepIds={invalidStepIds}
          chordIds={chordIds}
          templates={templates}
          songs={songs}
          alsoSaveAsTemplate={alsoSaveAsTemplate}
          disabled={isSaving}
          onTitle={setTitle}
          onChecklist={changeChecklist}
          onChordIds={setChordIds}
          onApplyTemplate={(tpl) => {
            setTitle(tpl.title);
            setDescription(tpl.description ?? '');
            setChecklist(tpl.checklist);
          }}
          onAlsoSaveAsTemplate={setAlsoSaveAsTemplate}
        />

        {SHOW_ASSIGNMENT_EXTRAS && (
          <AssignmentCreatePreview
            students={students.filter((stu) => studentIds.includes(stu.id))}
            song={selectedSong}
            title={title}
            dueDate={dueDate}
            dailyTargetMinutes={dailyTargetMinutes}
            stepCount={checklist.length}
            chordCount={chordIds.length}
            submissionType={submissionType}
          />
        )}

        <AssignmentCreateBar mode={mode} cancelHref={backHref} isSaving={isSaving} error={error} />
      </form>
    </div>
  );
};
