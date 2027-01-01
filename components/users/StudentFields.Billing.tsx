'use client';

import { useTranslations } from 'next-intl';

import { StudentFormCard } from './student-form/StudentFormCard';
import { StudentField, type StudentSectionProps } from './student-fields.shared';
import { inputClass, monoInputClass } from './student-form/student-fields.styles';

/**
 * Card 4 — Rate & notes: rate per lesson (zł; overrides the price list when a
 * package is sold) and goals/notes (2 fields). The billing cycle keeps its
 * default and has no control here. A teacher who does not run billing gets the
 * notes alone.
 */
export const StudentFieldsBilling = ({
  values,
  onChange,
  errors,
  canSetRate,
}: StudentSectionProps & { canSetRate: boolean }) => {
  const t = useTranslations('Users');
  const populated = [canSetRate ? values.lessonRate : '', values.goals].filter(
    (v) => v && v.trim()
  ).length;

  return (
    <StudentFormCard
      title={t(canSetRate ? 'fieldsBillingTitle' : 'fieldsNotesTitle')}
      populated={populated}
      total={canSetRate ? 2 : 1}
      testId="student-card-billing"
    >
      {canSetRate && (
        <div className="max-w-[220px]">
          <StudentField label={t('fieldsBillingRateLabel')} error={errors?.lessonRate}>
            <div className="relative">
              <input
                inputMode="decimal"
                value={values.lessonRate}
                onChange={(e) => onChange('lessonRate', e.target.value)}
                placeholder={t('fieldsBillingRatePlaceholder')}
                data-testid="lesson-rate-input"
                aria-invalid={Boolean(errors?.lessonRate)}
                className={`${monoInputClass} pr-9`}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-[family-name:var(--mono)] text-[13px] text-[var(--ink-4)]">
                zł
              </span>
            </div>
          </StudentField>
        </div>
      )}

      <StudentField label={t('fieldsBillingGoalsLabel')} hint={t('fieldsBillingGoalsHint')}>
        <textarea
          value={values.goals}
          onChange={(e) => onChange('goals', e.target.value)}
          placeholder={t('fieldsBillingGoalsPlaceholder')}
          maxLength={5000}
          className={`${inputClass} min-h-[90px] resize-y leading-normal`}
        />
      </StudentField>
    </StudentFormCard>
  );
};
