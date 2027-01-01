'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { StudentPillPicker } from '@/components/shared/student-pill-picker';
import { FormAvatar } from '@/components/shared/FormAvatar';
import type { StudentOption } from '@/lib/services/lesson-form-data';
import { LessonFormSegmented } from './LessonForm.Segmented';
import { FIELD, HINT, INPUT, INPUT_FILLED, LABEL, REQUIRED } from './lesson-form.styles';
import { joinLocal, splitLocal } from './lesson-form.helpers';

const DURATION_OPTIONS = [30, 45, 60];

type Props = {
  mode: 'create' | 'edit';
  students: StudentOption[];
  newStudentValue: string;
  studentId: string;
  studentEmail: string;
  scheduledLocal: string;
  durationMinutes: number;
  onStudentId: (v: string) => void;
  onStudentEmail: (v: string) => void;
  onScheduled: (v: string) => void;
  onDurationMinutes: (v: number) => void;
};

/** Edit mode: the lesson's student, read-only, with the reason it can't change. */
const LockedStudent = ({ student }: { student?: StudentOption }) => {
  const t = useTranslations('Lessons');
  return (
    <div className={FIELD} data-testid="lesson-student-locked">
      <span className={LABEL} id="lesson-student-label">
        {t('fieldStudent')}
      </span>
      <div
        aria-labelledby="lesson-student-label"
        className="flex items-center gap-2.5 rounded-lg border border-[var(--rule)] bg-[var(--rule-2)] px-3 py-2 text-[13px] text-[var(--ink)]"
      >
        <FormAvatar
          name={student?.name ?? null}
          email={student?.email}
          color={student?.color}
          size={24}
        />
        <span>{student?.name ?? student?.email ?? t('studentFallback')}</span>
      </div>
      <span className={HINT}>{t('studentLockedHint')}</span>
    </div>
  );
};

/** Section I — "who & when": student pills, then Date · Time · Duration. */
export const LessonFormFieldsWhoWhen = ({
  mode,
  students,
  newStudentValue,
  studentId,
  studentEmail,
  scheduledLocal,
  durationMinutes,
  onStudentId,
  onStudentEmail,
  onScheduled,
  onDurationMinutes,
}: Props) => {
  const t = useTranslations('Lessons');
  const isNewStudent = studentId === newStudentValue;
  const { date, time } = splitLocal(scheduledLocal);

  return (
    <div className="flex flex-col gap-4">
      {mode === 'edit' ? (
        <LockedStudent student={students.find((stu) => stu.id === studentId)} />
      ) : (
        <div className={FIELD}>
          <span className={LABEL} id="lesson-student-label">
            {t('fieldStudent')}
            <span className={REQUIRED}>*</span>
          </span>
          <StudentPillPicker
            students={students}
            selectedIds={studentId ? [studentId] : []}
            onToggle={(id) => onStudentId(id === studentId ? '' : id)}
            label={t('fieldStudent')}
            searchPlaceholder={t('searchStudentsPlaceholder')}
            extraPill={{
              label: t('newStudentOption'),
              isActive: isNewStudent,
              onClick: () => onStudentId(isNewStudent ? '' : newStudentValue),
            }}
          />
          {isNewStudent && (
            <>
              <input
                type="email"
                aria-label={t('studentEmailPlaceholder')}
                className={cn(INPUT, 'mt-2')}
                placeholder={t('studentEmailPlaceholder')}
                value={studentEmail}
                onChange={(e) => onStudentEmail(e.target.value)}
              />
              <span className={HINT}>{t('newStudentHint')}</span>
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className={FIELD}>
          <label className={LABEL} htmlFor="lesson-date">
            {t('fieldDate')}
            <span className={REQUIRED}>*</span>
          </label>
          <input
            id="lesson-date"
            type="date"
            className={cn(INPUT, date && INPUT_FILLED)}
            value={date}
            onChange={(e) => onScheduled(joinLocal(e.target.value, time))}
            required
          />
        </div>
        <div className={FIELD}>
          <label className={LABEL} htmlFor="lesson-time">
            {t('fieldTime')}
            <span className={REQUIRED}>*</span>
          </label>
          <input
            id="lesson-time"
            type="time"
            className={cn(INPUT, 'font-[family-name:var(--mono)]', time && INPUT_FILLED)}
            value={time}
            onChange={(e) => onScheduled(joinLocal(date, e.target.value))}
            required
          />
        </div>
        <div className={FIELD}>
          <span className={LABEL} id="lesson-duration-label">
            {t('fieldDuration')}
          </span>
          <LessonFormSegmented
            labelledBy="lesson-duration-label"
            value={durationMinutes}
            onChange={onDurationMinutes}
            options={DURATION_OPTIONS.map((minutes) => ({
              value: minutes,
              label: t('minutesUnit', { minutes }),
            }))}
          />
        </div>
      </div>
    </div>
  );
};
