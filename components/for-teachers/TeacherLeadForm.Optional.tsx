'use client';

import { useTranslations } from 'next-intl';

import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { StudentCountEnum, TeachingContextEnum } from '@/schemas/TeacherLeadSchema';
import { TeacherLeadChoice } from './TeacherLeadForm.Choice';
import { TeacherLeadField } from './TeacherLeadForm.Field';
import type { LeadFieldsProps } from './TeacherLeadForm.Fields';
import { TeacherLeadPain } from './TeacherLeadForm.Pain';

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
      <div className="grid gap-4 sm:grid-cols-2">
        <TeacherLeadChoice
          id="lead-context"
          label={t('context.label')}
          placeholder={t('context.placeholder')}
          value={values.teachingContext}
          options={TeachingContextEnum.options}
          optionLabel={(option) => t(`context.${option}`)}
          disabled={disabled}
          onChange={(value) => onChange('teachingContext', value)}
        />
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
      </div>
      <TeacherLeadPain {...props} />
      <div className="flex items-start gap-3">
        <Checkbox
          id="lead-consent"
          data-testid="lead-consent"
          checked={values.wantsContact}
          disabled={disabled}
          onCheckedChange={(checked) => onChange('wantsContact', checked === true)}
        />
        <Label htmlFor="lead-consent" className="text-[13px] leading-snug font-normal">
          {t('consent')}
        </Label>
      </div>
    </>
  );
};
