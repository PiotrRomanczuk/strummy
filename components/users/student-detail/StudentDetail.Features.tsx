'use client';

import { useTransition, useState } from 'react';
import { useTranslations } from 'next-intl';

import { setStudentFeature } from '@/app/actions/student-features';
import { Switch } from '@/components/ui/switch';
import { availableStudentFeatures, type StudentFeature } from '@/lib/config/student-features';

import { OvCard, OvCardHead, OvRow } from './overview/StudentDetail.OverviewCard';

type Props = { studentId: string; enabledFeatures: StudentFeature[] };

/** The teacher decides which optional features this student sees. */
export const StudentFeaturesCard = ({ studentId, enabledFeatures }: Props) => {
  const t = useTranslations('Users');
  const [enabled, setEnabled] = useState(enabledFeatures);
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const toggle = (feature: StudentFeature, isEnabled: boolean) => {
    const previous = enabled;
    setHasError(false);
    setEnabled(isEnabled ? [...enabled, feature] : enabled.filter((key) => key !== feature));
    startTransition(async () => {
      const result = await setStudentFeature({ studentId, feature, isEnabled });
      if (result.error) {
        setEnabled(previous);
        setHasError(true);
      }
    });
  };

  return (
    <OvCard testId="student-features">
      <OvCardHead title={t('detailFeaturesTitle')} sub={t('detailFeaturesEyebrow')} />
      {availableStudentFeatures().map((feature) => (
        <OvRow key={feature} className="items-start justify-between">
          <div className="min-w-0">
            <p>{t(`detailFeature.${feature}.name`)}</p>
            <p className="text-[13px] text-[var(--ink-3)]">{t(`detailFeature.${feature}.hint`)}</p>
          </div>
          <Switch
            aria-label={t(`detailFeature.${feature}.name`)}
            checked={enabled.includes(feature)}
            disabled={isPending}
            onCheckedChange={(isEnabled) => toggle(feature, isEnabled)}
          />
        </OvRow>
      ))}
      {hasError && (
        <p
          role="alert"
          className="border-t border-[var(--rule-2)] bg-[color-mix(in_srgb,var(--danger)_10%,var(--card))] px-[18px] py-2.5 text-[13px] text-[var(--danger)]"
        >
          {t('detailFeaturesError')}
        </p>
      )}
    </OvCard>
  );
};
