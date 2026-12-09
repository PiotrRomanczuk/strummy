'use client';

import { useTranslations } from 'next-intl';

import type { LessonFormat } from '@/schemas/LessonSchema';
import { LessonFormSegmented } from './LessonForm.Segmented';
import { FIELD, LABEL } from './lesson-form.styles';

type Props = {
  value: LessonFormat;
  onChange: (v: LessonFormat) => void;
};

/** In-person / Video call segmented toggle (mockup Section II · FORMAT). */
export const LessonFormFormatToggle = ({ value, onChange }: Props) => {
  const t = useTranslations('Lessons');
  return (
    <div className={FIELD}>
      <span className={LABEL} id="lesson-format-label">
        {t('formatLabel')}
      </span>
      <LessonFormSegmented
        labelledBy="lesson-format-label"
        value={value}
        onChange={onChange}
        options={[
          { value: 'in_person', label: t('formatInPerson') },
          { value: 'video', label: t('formatVideoCall') },
        ]}
      />
    </div>
  );
};
