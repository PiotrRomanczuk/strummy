'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { FormAvatar } from '@/components/shared/FormAvatar';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import type { SubmissionType } from '@/schemas/AssignmentSchema';

type Props = {
  students: StudentOption[];
  song?: SongOption;
  title: string;
  dueDate: string;
  dailyTargetMinutes: number | null;
  stepCount: number;
  chordCount: number;
  submissionType: SubmissionType;
};

const SUBMISSION_KEYS = {
  self_report: 'submissionTypeSelfReport',
  audio: 'submissionTypeAudioRecording',
  video: 'submissionTypeVideo',
  note: 'submissionTypeNote',
} as const;

/**
 * A picked day, not a moment: built and formatted in UTC it is the same day in
 * every browser. The browser's own midnight was the day before in UTC.
 */
const DUE_FORMAT = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const;

/** Design v2 preview: song in italic, student chips, due date in the locale, a one-line summary. */
export const AssignmentCreatePreview = ({
  students,
  song,
  title,
  dueDate,
  dailyTargetMinutes,
  stepCount,
  chordCount,
  submissionType,
}: Props) => {
  const t = useTranslations('Assignments');
  const format = useFormatter();
  const due = dueDate ? new Date(`${dueDate}T00:00:00Z`) : null;
  const dueLabel =
    due && !Number.isNaN(due.getTime()) ? format.dateTime(due, DUE_FORMAT) : t('previewNoDueDate');
  const counts = { steps: stepCount, chords: chordCount };
  const form = t(SUBMISSION_KEYS[submissionType]).toLocaleLowerCase();

  return (
    <aside aria-label={t('previewTitle')} className="rounded-xl border border-border bg-card p-5">
      <div className="mb-1.5 font-serif text-xl leading-tight font-medium italic">
        {title || song?.title || '—'}
      </div>
      <div className="mb-3.5 min-h-4 text-xs text-muted-foreground">{song?.author ?? ''}</div>

      {students.length > 0 && (
        <div className="mb-3.5 flex flex-wrap gap-1.5">
          {students.map((stu) => (
            <span
              key={stu.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background py-0.5 pr-2.5 pl-1 text-[11px]"
            >
              <FormAvatar name={stu.name} email={stu.email} color={stu.color} size={16} />
              {(stu.name ?? stu.email ?? '').split(' ')[0]}
            </span>
          ))}
        </div>
      )}

      <div className="border-t border-border pt-3 text-xs text-muted-foreground">
        {t('previewDueLabel')} <strong className="text-foreground">{dueLabel}</strong>
        {SHOW_ASSIGNMENT_EXTRAS && dailyTargetMinutes
          ? ` · ${t('createFormMinPerDay', { minutes: dailyTargetMinutes })}`
          : ''}
      </div>
      <div className="mt-2 text-sm">
        {SHOW_ASSIGNMENT_EXTRAS
          ? t('previewSummary', { ...counts, form })
          : t('previewSummaryCore', counts)}
      </div>
    </aside>
  );
};
