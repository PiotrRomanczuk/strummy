import { useTranslations } from 'next-intl';

import type { FamilyBilling as FamilyBillingData } from '@/lib/services/billing/family-billing-queries';

import { FamilyBilling } from './FamilyBilling';
import { FamilyBillingTabs, type BillingSubject } from './FamilyBilling.Tabs';

type Props = {
  billing: FamilyBillingData;
  subjects: BillingSubject[];
  activeId: string;
  /** Set when a parent looks at a child's billing. */
  childName?: string;
};

/** The student / parent billing screen: heading, subject switch (≥ 2 subjects), cards. */
export const FamilyBillingPage = ({ billing, subjects, activeId, childName }: Props) => {
  const t = useTranslations('Billing');

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8">
      <p className="font-[var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
        {t('familyEyebrow')}
      </p>
      <h1 className="mb-1.5 mt-1 font-[var(--serif)] text-[34px] italic leading-tight tracking-tight sm:text-[40px]">
        {childName ? t('familyTitleChild', { name: childName }) : t('familyTitle')}
      </h1>
      <p className="mb-6 text-sm text-[var(--ink-3)]">{t('familySubtitle')}</p>

      <FamilyBillingTabs subjects={subjects} activeId={activeId} />

      <FamilyBilling billing={billing} />
    </div>
  );
};
