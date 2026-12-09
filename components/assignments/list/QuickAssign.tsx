'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useAssignmentFormSubmit } from '@/components/assignments/create/useAssignmentFormSubmit';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';
import {
  DAILY_TARGET_OPTIONS,
  SubmissionTypeEnum,
  type SubmissionType,
} from '@/schemas/AssignmentSchema';

import { QA_INPUT, QaField, QaStudents } from './QuickAssign.Fields';
import { QaSong } from './QuickAssign.Song';

const SUBMISSION_KEYS: Record<SubmissionType, string> = {
  self_report: 'submissionTypeSelfReport',
  audio: 'submissionTypeAudioRecording',
  video: 'submissionTypeVideo',
  note: 'submissionTypeNote',
};

/** Design v2 1a "Szybkie zadanie" composer, the list page's right-hand card. */
export const QuickAssign = ({
  students,
  songs,
}: {
  students: StudentOption[];
  songs: SongOption[];
}) => {
  const t = useTranslations('Assignments');
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [songId, setSongId] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dailyTarget, setDailyTarget] = useState<number | null>(null);
  const [submissionType, setSubmissionType] = useState<SubmissionType>('self_report');
  const song = songs.find((s) => s.id === songId);

  const { error, fieldErrors, isSaving, handleSubmit } = useAssignmentFormSubmit({
    mode: 'create',
    studentIds,
    title: '',
    fallbackTitle: song?.title ?? '',
    description,
    dueDate,
    songId,
    checklist: [],
    chordIds: [],
    dailyTargetMinutes: dailyTarget,
    submissionType,
  });
  // The hook reports which field failed; the wording is ours (it is English there).
  const studentError = fieldErrors.student ? t('quickAssignErrorStudent') : null;
  const titleError = fieldErrors.title ? t('quickAssignErrorTitle') : null;

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t('quickAssignTitle')}
      className="rounded-xl border border-[var(--rule)] bg-[var(--card)]"
    >
      <div className="px-6 pt-5 pb-3.5">
        <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.14em] text-[var(--ink-4)] uppercase">
          {t('quickAssignEyebrow')}
        </div>
        <div className="mt-1 font-[family-name:var(--serif)] text-xl font-medium">
          {t('quickAssignTitle')}
        </div>
      </div>
      <div className="flex flex-col gap-3.5 px-6 pb-6">
        <QaField label={t('quickAssignToStudents')}>
          <QaStudents
            students={students}
            selectedIds={studentIds}
            addLabel={t('quickAssignAdd')}
            onAdd={(id) => setStudentIds((ids) => [...ids, id])}
            onRemove={(id) => setStudentIds((ids) => ids.filter((x) => x !== id))}
          />
          {studentError && (
            <p role="alert" className="mt-1.5 text-xs text-[var(--danger)]">
              {studentError}
            </p>
          )}
        </QaField>
        <QaField label={t('createFormSongDrillLabel')}>
          <QaSong
            songs={songs}
            songId={songId}
            placeholder={t('createFormNoSongOption')}
            onSongId={setSongId}
          />
          {titleError && (
            <p role="alert" className="mt-1.5 text-xs text-[var(--danger)]">
              {titleError}
            </p>
          )}
        </QaField>
        <QaField label={t('createFormTaskLabel')} htmlFor="quick-assign-task">
          <Textarea
            id="quick-assign-task"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('createFormBriefPlaceholder')}
            className="min-h-[72px] resize-y"
          />
        </QaField>
        <div className="grid grid-cols-2 gap-2.5">
          <QaField label={t('quickAssignDue')} htmlFor="quick-assign-due">
            <input
              id="quick-assign-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={QA_INPUT}
            />
          </QaField>
          <QaField label={t('createFormDailyTargetLabel')} htmlFor="quick-assign-target">
            <select
              id="quick-assign-target"
              value={dailyTarget ?? ''}
              onChange={(e) => setDailyTarget(e.target.value ? Number(e.target.value) : null)}
              className={cn(QA_INPUT, 'cursor-pointer')}
            >
              <option value="">{t('createFormNoTargetOption')}</option>
              {DAILY_TARGET_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {t('createFormMinPerDay', { minutes: m })}
                </option>
              ))}
            </select>
          </QaField>
        </div>
        <QaField label={t('submissionTypeQuestion')}>
          <div role="radiogroup" className="flex flex-wrap gap-1.5">
            {SubmissionTypeEnum.options.map((opt) => {
              const isOn = submissionType === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={isOn}
                  onClick={() => setSubmissionType(opt)}
                  className={cn(
                    'cursor-pointer rounded-md border px-2.5 py-1.5 text-xs max-md:min-h-11',
                    isOn
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                      : 'border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-3)]'
                  )}
                >
                  {t(SUBMISSION_KEYS[opt])}
                </button>
              );
            })}
          </div>
        </QaField>
        {error && (
          <p role="alert" className="font-[family-name:var(--mono)] text-xs text-[var(--danger)]">
            {error}
          </p>
        )}
        <Button type="submit" disabled={isSaving} className="mt-1.5 w-full">
          {isSaving ? t('createFormSavingButton') : t('quickAssignSend')}
        </Button>
      </div>
    </form>
  );
};
