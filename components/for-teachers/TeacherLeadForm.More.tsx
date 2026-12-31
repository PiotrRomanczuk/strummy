'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { StudentCountEnum } from '@/schemas/TeacherLeadSchema';
import { TeacherLeadChoice } from './TeacherLeadForm.Choice';
import type { LeadFieldsProps } from './TeacherLeadForm.Fields';
import { TeacherLeadPain } from './TeacherLeadForm.Pain';

const PANEL_ID = 'lead-more-panel';

/** What the visitor may tell but need not: closed until asked for. */
export const TeacherLeadMore = (props: LeadFieldsProps) => {
  const { values, errors, disabled, onChange } = props;
  const t = useTranslations('ForTeachers.form');
  const [isOpen, setIsOpen] = useState(false);

  // A message inside a closed section could be neither read nor focused, so the
  // section opens when one appears. Only then: the visitor may close it again.
  const hasError = Boolean(errors.biggestPain);
  const [hadError, setHadError] = useState(hasError);
  if (hasError !== hadError) {
    setHadError(hasError);
    if (hasError) setIsOpen(true);
  }

  return (
    <div>
      <Button
        type="button"
        variant="ghost"
        data-testid="lead-more"
        aria-expanded={isOpen}
        aria-controls={PANEL_ID}
        onClick={() => setIsOpen((open) => !open)}
        className="h-11 w-full justify-between px-0 text-[14px] has-[>svg]:px-0 text-[var(--ink-2)]"
      >
        {t('more')}
        <ChevronDown className={isOpen ? 'rotate-180' : undefined} aria-hidden />
      </Button>

      <div id={PANEL_ID} hidden={!isOpen} className="space-y-4 pt-2">
        <TeacherLeadChoice
          id="lead-students"
          label={t('students.label')}
          placeholder={t('students.placeholder')}
          value={values.studentCount}
          options={StudentCountEnum.options}
          optionLabel={(option) => t(`students.${option}`)}
          disabled={disabled}
          onChange={(value) => onChange('studentCount', value)}
        />
        <TeacherLeadPain {...props} />
      </div>
    </div>
  );
};
