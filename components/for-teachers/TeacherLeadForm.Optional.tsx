'use client';

import { useTranslations } from 'next-intl';

import { TeacherLeadField } from './TeacherLeadForm.Field';
import type { LeadFieldsProps } from './TeacherLeadForm.Fields';
import { TeacherLeadMore } from './TeacherLeadForm.More';

export const TeacherLeadOptional = (props: LeadFieldsProps) => {
  const { values, errors, disabled, onChange, onBlur } = props;
  const t = useTranslations('ForTeachers.form');

  return (
    <>
      <p className="border-t border-[var(--rule)] pt-4 text-[12.5px] text-[var(--ink-3)] first-letter:uppercase">
        {t('optional')}
      </p>
      <TeacherLeadField
        field="phone"
        label={t('phone')}
        type="tel"
        value={values.phone}
        error={errors.phone}
        disabled={disabled}
        autoComplete="tel"
        placeholder={t('phonePlaceholder')}
        onChange={(value) => onChange('phone', value)}
        onBlur={() => onBlur('phone')}
      />
      <TeacherLeadField
        field="preferredTime"
        label={t('time')}
        value={values.preferredTime}
        error={errors.preferredTime}
        disabled={disabled}
        placeholder={t('timePlaceholder')}
        onChange={(value) => onChange('preferredTime', value)}
        onBlur={() => onBlur('preferredTime')}
      />
      <TeacherLeadMore {...props} />
    </>
  );
};
