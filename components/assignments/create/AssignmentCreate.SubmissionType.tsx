'use client';

import { useTranslations } from 'next-intl';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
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
      <ToggleGroup
        type="single"
        variant="segment"
        aria-labelledby="assignment-proof-label"
        value={value}
        disabled={disabled}
        onValueChange={(next) => next && onChange(next as SubmissionType)}
      >
        {SubmissionTypeEnum.options.map((option) => (
          <ToggleGroupItem key={option} value={option}>
            {labels[option]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
};
