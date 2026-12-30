'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { AssignmentAI } from '@/components/assignments/form/AssignmentAI';
import FormAlert from '@/components/shared/FormAlert';
import type { AssignmentTemplateRow } from '@/lib/services/assignment-template-queries';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import { SHOW_AI_FEATURES, SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import { blankStepIds, type ChecklistItem, type SubmissionType } from '@/schemas/AssignmentSchema';

import { lowestLevel, timeUntilDue } from './assignment-ai.helpers';
import { AssignmentCreateExtras } from './AssignmentCreate.Extras';
import { AssignmentCreateFields } from './AssignmentCreate.Fields';
import { AssignmentCreateHeader } from './AssignmentCreate.Header';
import { AssignmentCreatePreview } from './AssignmentCreate.Preview';
import { AssignmentCreateSection } from './AssignmentCreate.Section';
import { AssignmentSubmissionTypeToggle } from './AssignmentCreate.SubmissionType';
import type { HomeworkLesson } from './assignment-submit.helpers';
import { useAssignmentFormSubmit } from './useAssignmentFormSubmit';

const FORM_ID = 'assignment-form';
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

/** Design v2 "New *assignment*." — five sections beside a live preview; edit drops "Who". */
export const AssignmentCreate = ({
  mode,
  students,
  songs,
  templates,
  defaultStudentId,
  lesson,
  initial,
}: Props) => {
  const t = useTranslations('Assignments');
  const firstStudent = initial?.studentId ?? lesson?.studentId ?? defaultStudentId;
  const [studentIds, setStudentIds] = useState<string[]>(firstStudent ? [firstStudent] : []);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [dueDate, setDueDate] = useState(toDateInput(initial?.dueDate ?? null));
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
    onSent: (sent) => setStudentIds((ids) => ids.filter((id) => !sent.includes(id))),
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

  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 pb-44 md:px-8 md:pt-7 md:pb-16">
      <AssignmentCreateHeader
        mode={mode}
        backHref={
          initial ? `/dashboard/assignments/${initial.assignmentId}` : '/dashboard/assignments'
        }
        backLabel={initial ? (selectedSong?.title ?? initial.title) : t('createFormCrumb')}
        subtitle={
          mode === 'edit'
            ? t('createFormSubtitleEdit', { student: firstName })
            : t('createFormSubtitle')
        }
        formId={FORM_ID}
        isSaving={isSaving}
      />

      {mode === 'edit' && (
        <div className="mb-4">
          <FormAlert
            type="info"
            message={t(
              SHOW_ASSIGNMENT_EXTRAS ? 'createFormEditNotice' : 'createFormEditNoticeCore'
            )}
          />
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-destructive bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <b>{t('createFormSaveErrorTitle')}</b>
          <div>{error}</div>
          <div>{t('createFormSaveErrorKept')}</div>
        </div>
      )}

      <form
        id={FORM_ID}
        onSubmit={handleSubmit}
        noValidate
        className="grid items-start gap-6 lg:grid-cols-[1fr_320px]"
      >
        <div className="rounded-xl border border-border bg-card p-5 md:p-6">
          <AssignmentCreateFields
            mode={mode}
            students={students}
            songs={songs}
            studentIds={studentIds}
            dueDate={dueDate}
            songId={songId}
            description={description}
            dailyTargetMinutes={dailyTargetMinutes}
            fieldErrors={fieldErrors}
            onToggleStudent={toggleStudent}
            onDueDate={setDueDate}
            onSongId={(v) => {
              setSongId(v);
              if (fieldErrors.title) clearFieldError('title');
            }}
            onDescription={(v) => {
              setDescription(v);
              if (fieldErrors.title) clearFieldError('title');
            }}
            onDailyTargetMinutes={setDailyTargetMinutes}
            descriptionExtra={
              SHOW_AI_FEATURES ? (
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
              ) : null
            }
          />

          {SHOW_ASSIGNMENT_EXTRAS && (
            <AssignmentCreateSection
              numeral={t('createFormNumeralProof')}
              title={t('createFormSectionSubmissionTitle')}
            >
              <AssignmentSubmissionTypeToggle
                value={submissionType}
                onChange={setSubmissionType}
                disabled={isSaving}
              />
            </AssignmentCreateSection>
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
        </div>

        <aside className="rounded-xl border border-border bg-card p-5 lg:sticky lg:top-4">
          <div className="mb-3.5 font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
            {t('previewTitle')}
          </div>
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
        </aside>
      </form>
    </div>
  );
};
