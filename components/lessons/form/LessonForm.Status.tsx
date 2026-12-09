'use client';

import { useTranslations } from 'next-intl';

import { LessonFormSegmented } from './LessonForm.Segmented';
import { FIELD, LABEL } from './lesson-form.styles';

const LESSON_STATUS_KEYS = [
  { value: 'SCHEDULED', labelKey: 'statusScheduled' },
  { value: 'IN_PROGRESS', labelKey: 'statusInProgress' },
  { value: 'COMPLETED', labelKey: 'statusCompleted' },
  { value: 'CANCELLED', labelKey: 'statusCancelled' },
];

/** Edit-mode status switch — takes the Repeats slot (recurrence is create-only). */
export const LessonFormStatus = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) => {
  const t = useTranslations('Lessons');
  return (
    <div className={FIELD}>
      <span className={LABEL} id="lesson-status-label">
        {t('colStatus')}
      </span>
      <LessonFormSegmented
        labelledBy="lesson-status-label"
        value={value}
        onChange={onChange}
        options={LESSON_STATUS_KEYS.map((opt) => ({
          value: opt.value,
          label: t(opt.labelKey),
        }))}
      />
    </div>
  );
};
