'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { StudentFormCard } from './StudentFormCard';
import { StudentField, type StudentSectionProps } from './student-fields.shared';
import { fieldRowClass, inputClass, invalidInputClass } from './student-fields.styles';

type Props = StudentSectionProps & {
  /** Edit context manages the invite email via the dedicated invite flow. */
  showStudentEmail?: boolean;
};

/**
 * Card 2 — Contact: student email + phone; the guardian name + email are
 * folded under "+ Opiekun (opcjonalnie)" (the product is for adults) and
 * open on their own when the form already holds a value for them.
 */
export const StudentFieldsContact = ({
  values,
  onChange,
  errors,
  showStudentEmail = true,
}: Props) => {
  const t = useTranslations('Users');
  const [isGuardianOpen, setIsGuardianOpen] = useState(() =>
    Boolean(values.parentName.trim() || values.parentEmail.trim())
  );
  const shown = [
    showStudentEmail ? values.studentEmail : null,
    values.phone,
    ...(isGuardianOpen ? [values.parentName, values.parentEmail] : []),
  ].filter((v): v is string => v !== null);
  const populated = shown.filter((v) => v.trim()).length;

  return (
    <StudentFormCard
      title={t('fieldsContactTitle')}
      populated={populated}
      total={shown.length}
      testId="student-card-contact"
    >
      <div className={fieldRowClass}>
        {showStudentEmail && (
          <StudentField
            label={t('fieldsContactStudentEmailLabel')}
            hint={t('fieldsContactStudentEmailHint')}
            error={errors?.studentEmail}
          >
            <input
              type="email"
              value={values.studentEmail}
              onChange={(e) => onChange('studentEmail', e.target.value)}
              placeholder={t('fieldsContactStudentEmailPlaceholder')}
              aria-invalid={Boolean(errors?.studentEmail)}
              className={cn(inputClass, errors?.studentEmail && invalidInputClass)}
            />
          </StudentField>
        )}
        <StudentField label={t('fieldsContactStudentPhoneLabel')}>
          <input
            type="tel"
            value={values.phone}
            onChange={(e) => onChange('phone', e.target.value)}
            placeholder={t('fieldsContactStudentPhonePlaceholder')}
            maxLength={50}
            className={inputClass}
          />
        </StudentField>
      </div>

      <button
        type="button"
        aria-expanded={isGuardianOpen}
        onClick={() => setIsGuardianOpen((v) => !v)}
        className="self-start py-1 text-left text-[13px] text-[var(--gold-2)] underline-offset-2 hover:underline max-md:min-h-11"
      >
        {isGuardianOpen ? t('fieldsContactGuardianHide') : t('fieldsContactGuardianShow')}
      </button>

      {isGuardianOpen && (
        <div className={fieldRowClass}>
          <StudentField
            label={t('fieldsContactParentNameLabel')}
            hint={t('fieldsContactParentNameHint')}
          >
            <input
              value={values.parentName}
              onChange={(e) => onChange('parentName', e.target.value)}
              placeholder={t('fieldsContactParentNamePlaceholder')}
              maxLength={200}
              className={inputClass}
            />
          </StudentField>
          <StudentField label={t('fieldsContactParentEmailLabel')} error={errors?.parentEmail}>
            <input
              type="email"
              value={values.parentEmail}
              onChange={(e) => onChange('parentEmail', e.target.value)}
              placeholder={t('fieldsContactParentEmailPlaceholder')}
              aria-invalid={Boolean(errors?.parentEmail)}
              className={cn(inputClass, errors?.parentEmail && invalidInputClass)}
            />
          </StudentField>
        </div>
      )}
    </StudentFormCard>
  );
};
