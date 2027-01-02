'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FormSection } from '@/components/shared/FormSection';
import { FormPageHeader, FormTitleAccent } from '@/components/shared/FormPageHeader';
import { FormPreviewPanel } from '@/components/shared/FormPreviewPanel';
import { WEEK_OPTIONS } from '@/schemas/RecurringLessonSchema';
import type { LessonFormat } from '@/schemas/LessonSchema';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import { LessonFormFieldsWhoWhen } from './LessonForm.Fields.WhoWhen';
import { LessonFormFieldsSongs } from './LessonForm.Fields.Songs';
import { LessonFormFieldsNotes } from './LessonForm.Fields.Notes';
import { LessonFormFormatToggle } from './LessonForm.Fields.Format';
import { LessonFormStatus } from './LessonForm.Status';
import { nextSlotLocal, splitLocal, toLocalInput } from './lesson-form.helpers';
import { LessonFormPreview } from './LessonForm.Preview';
import { LessonFormRecurring } from './LessonForm.Recurring';
import { LessonNotesAI } from '@/components/lessons/form/LessonNotesAI';
import { SHOW_AI_FEATURES, SHOW_LESSON_EXTRAS } from '@/lib/config/features';
import { cn } from '@/lib/utils';
import { useLessonFormSubmit } from './useLessonFormSubmit';

const NEW_STUDENT = '__new__';
const FORM_ID = 'lesson-form';

const splitParts = (local: string): string[] => {
  const { date, time } = splitLocal(local);
  return [date, time];
};
const DEFAULT_DURATION_MINUTES = 45;
const DEFAULT_FORMAT: LessonFormat = 'in_person';

type Props = {
  mode: 'create' | 'edit';
  students: StudentOption[];
  songs: SongOption[];
  /** Create-mode prefill, e.g. arriving from a student's "Schedule lesson". */
  defaultStudentId?: string;
  /** Create-mode prefill from the list's "Recurring…" button. */
  defaultRepeatWeekly?: boolean;
  initial?: {
    lessonId: string;
    studentId: string;
    title: string | null;
    notes: string | null;
    scheduledAt: string;
    status: string;
    durationMinutes: number | null;
    format: string | null;
    songIds: string[];
  };
};

const toFormat = (value: string | null | undefined): LessonFormat =>
  value === 'video' ? 'video' : DEFAULT_FORMAT;

export const LessonForm = ({
  mode,
  students,
  songs,
  defaultStudentId,
  defaultRepeatWeekly = false,
  initial,
}: Props) => {
  const t = useTranslations('Lessons');
  const [studentId, setStudentId] = useState(initial?.studentId ?? defaultStudentId ?? '');
  const [studentEmail, setStudentEmail] = useState('');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [status, setStatus] = useState(initial?.status ?? 'SCHEDULED');
  const slot = useLessonSlot(students, studentId, initial);
  const { scheduledLocal, durationMinutes } = slot;
  const pickStudent = (id: string) => {
    setStudentId(id);
    slot.followStudent(id);
  };
  const [format, setFormat] = useState<LessonFormat>(toFormat(initial?.format));
  const [songIds, setSongIds] = useState<string[]>(initial?.songIds ?? []);
  const [openedSongIds] = useState(initial?.songIds);
  const [repeatWeekly, setRepeatWeekly] = useState(defaultRepeatWeekly);
  const [repeatWeeks, setRepeatWeeks] = useState<number>(WEEK_OPTIONS[0].value);

  const isNewStudent = studentId === NEW_STUDENT;
  const isSeries = mode === 'create' && repeatWeekly;

  const selectedStudent = students.find((stu) => stu.id === studentId);
  const aiStudentName = isNewStudent ? studentEmail : (selectedStudent?.name ?? '');
  const aiSongsCovered = songIds
    .map((id) => songs.find((song) => song.id === id)?.title)
    .filter((title): title is string => Boolean(title));

  const { error, isSaving, handleSubmit } = useLessonFormSubmit({
    mode,
    initialLessonId: initial?.lessonId,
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
  });

  const sectionI = [
    ...(mode === 'create' ? [studentId || studentEmail] : []),
    ...splitParts(scheduledLocal),
    durationMinutes,
  ];
  const submitLabel = isSaving
    ? t('saving')
    : mode === 'edit'
      ? t('saveChanges')
      : isSeries
        ? t('scheduleSeries', { count: repeatWeeks })
        : t('scheduleLesson');

  return (
    <div
      className={cn(
        'min-h-full bg-[var(--ivory)] px-4 pt-4 pb-6 text-[13px] leading-[1.4] text-[var(--ink)] md:px-10 md:pt-7 md:pb-[120px]',
        // One column without the preview: the submit button stays beside the fields.
        !SHOW_LESSON_EXTRAS && 'max-w-[960px]'
      )}
    >
      <FormPageHeader
        crumbLabel={t('title')}
        crumbHref="/dashboard/lessons"
        current={mode === 'edit' ? t('editLesson') : t('newLessonShort')}
        title={
          <>
            {mode === 'edit' ? t('formTitleEdit') : t('formTitleCreate')}{' '}
            <FormTitleAccent>{t('formTitleNoun')}</FormTitleAccent>.
          </>
        }
        sub={t('formSubtitle')}
        cancelHref={initial ? `/dashboard/lessons/${initial.lessonId}` : '/dashboard/lessons'}
        cancelLabel={t('cancel')}
        submitLabel={submitLabel}
        formId={FORM_ID}
        isSaving={isSaving}
        showSubmitOnPhone={false}
      />

      {error && (
        <div
          role="alert"
          className="mb-4 font-[family-name:var(--mono)] text-[13px] text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      <form
        id={FORM_ID}
        onSubmit={handleSubmit}
        className={SHOW_LESSON_EXTRAS ? 'ui-grid-form' : undefined}
      >
        <div>
          <FormSection
            numeral={t('numeralWhoWhen')}
            title={t('sectionStudentTime')}
            count={sectionI.length}
            populated={sectionI.filter(Boolean).length}
          >
            <LessonFormFieldsWhoWhen
              mode={mode}
              students={students}
              newStudentValue={NEW_STUDENT}
              studentId={studentId}
              studentEmail={studentEmail}
              scheduledLocal={scheduledLocal}
              durationMinutes={durationMinutes}
              onStudentId={pickStudent}
              onStudentEmail={setStudentEmail}
              onScheduled={slot.setScheduled}
              onDurationMinutes={slot.setDuration}
            />
          </FormSection>

          <FormSection
            numeral={t('numeralFormat')}
            title={t('sectionLocation')}
            count={2}
            populated={2}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <LessonFormFormatToggle value={format} onChange={setFormat} />
              {mode === 'create' ? (
                <LessonFormRecurring
                  repeatWeekly={repeatWeekly}
                  weeks={repeatWeeks}
                  scheduledLocal={scheduledLocal}
                  disabled={isSaving}
                  onRepeatWeekly={setRepeatWeekly}
                  onWeeks={setRepeatWeeks}
                />
              ) : (
                <div className="sm:col-span-2">
                  <LessonFormStatus value={status} onChange={setStatus} />
                </div>
              )}
            </div>
          </FormSection>

          <FormSection
            numeral={t('numeralPlan')}
            title={t('sectionSongsToCover')}
            count={songs.length}
            populated={songIds.length}
          >
            <LessonFormFieldsSongs songs={songs} songIds={songIds} onSongIds={setSongIds} />
          </FormSection>

          <FormSection
            numeral={t('numeralNotes')}
            title={t('sectionPlanNotes')}
            count={2}
            populated={[title, notes].filter(Boolean).length}
          >
            <LessonFormFieldsNotes
              title={title}
              notes={notes}
              onTitle={setTitle}
              onNotes={setNotes}
            />
            {SHOW_AI_FEATURES && (
              <div data-testid="lesson-notes-ai" className="mt-3">
                <LessonNotesAI
                  studentName={aiStudentName}
                  studentId={isNewStudent ? undefined : studentId || undefined}
                  songsCovered={aiSongsCovered}
                  lessonTopic={title}
                  onNotesGenerated={setNotes}
                  disabled={isSaving}
                />
              </div>
            )}
          </FormSection>
        </div>

        {SHOW_LESSON_EXTRAS && (
          <div className="max-[860px]:hidden">
            <FormPreviewPanel label={t('previewLabel')}>
              <LessonFormPreview
                student={selectedStudent}
                studentEmail={studentEmail}
                scheduledLocal={scheduledLocal}
                durationMinutes={durationMinutes}
                format={format}
                repeatWeeks={mode === 'edit' ? undefined : isSeries ? repeatWeeks : null}
                songs={songs}
                songIds={songIds}
              />
            </FormPreviewPanel>
          </div>
        )}
      </form>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mt-2 border-t border-[var(--rule)] bg-[var(--ivory)] py-3 md:hidden">
        <button
          type="submit"
          form={FORM_ID}
          disabled={isSaving}
          data-testid="lesson-submit-bottom"
          className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--ink)] px-4 text-base font-medium text-[var(--paper)] disabled:cursor-wait disabled:opacity-70"
        >
          <Check size={16} strokeWidth={2} aria-hidden="true" />
          {submitLabel}
        </button>
      </div>
    </div>
  );
};

/**
 * Date and length of a new lesson, filled from the student's recurring slot
 * (#3744). Until the teacher edits either field, changing the student
 * re-fills them from the new student's slot, or clears them when that
 * student has none (#1575 review); after an edit they stay as typed.
 */
function useLessonSlot(students: Props['students'], studentId: string, initial: Props['initial']) {
  const slotOf = (id: string) => students.find((stu) => stu.id === id)?.slot;
  const [scheduledLocal, setScheduledLocal] = useState(() =>
    initial ? toLocalInput(initial.scheduledAt) : nextSlotLocal(slotOf(studentId), new Date())
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    initial?.durationMinutes ?? slotOf(studentId)?.minutes ?? DEFAULT_DURATION_MINUTES
  );
  const [isEdited, setIsEdited] = useState(Boolean(initial));
  return {
    scheduledLocal,
    durationMinutes,
    followStudent: (id: string) => {
      if (isEdited) return;
      const next = slotOf(id);
      setScheduledLocal(nextSlotLocal(next, new Date()));
      setDurationMinutes(next?.minutes ?? DEFAULT_DURATION_MINUTES);
    },
    setScheduled: (value: string) => {
      setIsEdited(true);
      setScheduledLocal(value);
    },
    setDuration: (value: number) => {
      setIsEdited(true);
      setDurationMinutes(value);
    },
  };
}
