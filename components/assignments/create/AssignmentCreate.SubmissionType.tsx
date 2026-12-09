'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { SubmissionTypeEnum, type SubmissionType } from '@/schemas/AssignmentSchema';

type Props = {
  value: SubmissionType;
  onChange: (value: SubmissionType) => void;
  disabled?: boolean;
};

/** Segmented toggle declaring the expected proof (self-report / audio / video / note). */
export const AssignmentSubmissionTypeToggle = ({ value, onChange, disabled }: Props) => {
  const t = useTranslations('Assignments');
  const labels: Record<SubmissionType, string> = {
    self_report: t('submissionTypeSelfReport'),
    audio: t('submissionTypeAudioRecording'),
    video: t('submissionTypeVideo'),
    note: t('submissionTypeNote'),
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span
        id="assignment-proof-label"
        className="font-mono text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
      >
        {t('submissionTypeQuestion')}
      </span>
      <div
        role="radiogroup"
        aria-labelledby="assignment-proof-label"
        className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1"
      >
        {SubmissionTypeEnum.options.map((option) => {
          const isSelected = value === option;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option)}
              className={cn(
                'min-h-11 rounded-md px-3 text-sm whitespace-nowrap transition-colors md:min-h-8',
                isSelected
                  ? 'bg-card font-medium text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {labels[option]}
            </button>
          );
        })}
      </div>
    </div>
  );
};
