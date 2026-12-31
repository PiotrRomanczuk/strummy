'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { StudentFormCard } from './student-form/StudentFormCard';
import { StudentField, type StudentSectionProps } from './student-fields.shared';
import { fieldRowClass } from './student-form/student-fields.styles';

type Props = StudentSectionProps & {
  /** Edit context manages the invite email via the dedicated invite flow. */
  showStudentEmail?: boolean;
  /** The first payment is recorded here, and it sends the invite by itself. */
  isInvitedOnPayment?: boolean;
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
  isInvitedOnPayment = false,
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
            hint={t(
              isInvitedOnPayment
                ? 'fieldsContactStudentEmailHint'
                : 'fieldsContactStudentEmailHintManual'
            )}
            error={errors?.studentEmail}
          >
            <Input
              type="email"
              value={values.studentEmail}
              onChange={(e) => onChange('studentEmail', e.target.value)}
              placeholder={t('fieldsContactStudentEmailPlaceholder')}
              data-testid="student-email-input"
              aria-invalid={Boolean(errors?.studentEmail)}
            />
          </StudentField>
        )}
        <StudentField label={t('fieldsContactStudentPhoneLabel')}>
          <Input
            type="tel"
            value={values.phone}
            onChange={(e) => onChange('phone', e.target.value)}
            placeholder={t('fieldsContactStudentPhonePlaceholder')}
            maxLength={50}
          />
        </StudentField>
      </div>

      <Button
        type="button"
        variant="link"
        size="sm"
        aria-expanded={isGuardianOpen}
        data-testid="guardian-toggle"
        onClick={() => setIsGuardianOpen((v) => !v)}
        className="self-start px-0"
      >
        {isGuardianOpen ? t('fieldsContactGuardianHide') : t('fieldsContactGuardianShow')}
      </Button>

      {isGuardianOpen && (
        <div className={fieldRowClass}>
          <StudentField
            label={t('fieldsContactParentNameLabel')}
            hint={t('fieldsContactParentNameHint')}
          >
            <Input
              value={values.parentName}
              onChange={(e) => onChange('parentName', e.target.value)}
              placeholder={t('fieldsContactParentNamePlaceholder')}
              data-testid="guardian-name-input"
              maxLength={200}
            />
          </StudentField>
          <StudentField label={t('fieldsContactParentEmailLabel')} error={errors?.parentEmail}>
            <Input
              type="email"
              value={values.parentEmail}
              onChange={(e) => onChange('parentEmail', e.target.value)}
              placeholder={t('fieldsContactParentEmailPlaceholder')}
              data-testid="guardian-email-input"
              aria-invalid={Boolean(errors?.parentEmail)}
            />
          </StudentField>
        </div>
      )}
    </StudentFormCard>
  );
};
