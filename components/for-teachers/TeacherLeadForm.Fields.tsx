'use client';

import { useTranslations } from 'next-intl';

import { TeacherLeadField } from './TeacherLeadForm.Field';
import { TeacherLeadOptional } from './TeacherLeadForm.Optional';
import type { LeadFieldErrors, ValidatedField } from './teacher-lead-form.constants';
import type { LeadFieldValues, SetLeadField } from './teacher-lead-form.types';

export type LeadFieldsProps = {
  values: LeadFieldValues;
  errors: LeadFieldErrors;
  disabled: boolean;
  onChange: SetLeadField;
  onBlur: (field: ValidatedField) => void;
};

/** The two required fields first, then everything the visitor may skip. */
export const TeacherLeadFields = (props: LeadFieldsProps) => {
  const { values, errors, disabled, onChange, onBlur } = props;
  const t = useTranslations('ForTeachers.form');

  return (
    <>
      <TeacherLeadField
        field="fullName"
        label={t('name')}
        value={values.fullName}
        error={errors.fullName}
        disabled={disabled}
        required
        autoComplete="name"
        placeholder={t('namePlaceholder')}
        onChange={(value) => onChange('fullName', value)}
        onBlur={() => onBlur('fullName')}
      />
      <TeacherLeadField
        field="email"
        label={t('email')}
        type="email"
        value={values.email}
        error={errors.email}
        disabled={disabled}
        required
        autoComplete="email"
        placeholder={t('emailPlaceholder')}
        onChange={(value) => onChange('email', value)}
        onBlur={() => onBlur('email')}
      />

      <TeacherLeadOptional {...props} />

      {/* Honeypot — off-screen rather than display:none, which some bots skip. */}
      <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="lead-website">{t('honeypot')}</label>
        <input
          id="lead-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(e) => onChange('website', e.target.value)}
        />
      </div>
    </>
  );
};
