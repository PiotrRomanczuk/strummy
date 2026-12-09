import { useLocale, useTranslations } from 'next-intl';

import type { PriceListItem } from '@/lib/services/billing/family-billing-queries';
import { formatPln } from '@/lib/services/billing/package-price';

import { FamilyBillingCard } from './FamilyBilling.Card';
import { BILLING_ROW } from './family-billing.styles';

type Props = { priceList: PriceListItem[] };

/** The teacher's packages at this student's price. Read-only: the teacher issues a package. */
export const FamilyBillingPriceList = ({ priceList }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  if (priceList.length === 0) return null;

  return (
    <FamilyBillingCard title={t('familyPriceListEyebrow')} aside={t('familyPriceListTitle')}>
      <ul className="m-0 list-none p-0">
        {priceList.map((item) => (
          <li key={item.id} className={`${BILLING_ROW} !flex-row items-baseline justify-between`}>
            <span className="min-w-0 text-sm text-[var(--ink-2)]">
              {item.name} · {t('packageLessons', { count: item.lessonCount })}
            </span>
            <span className="shrink-0 text-sm font-medium tabular-nums text-[var(--ink)]">
              {formatPln(item.priceCents, locale)}
            </span>
          </li>
        ))}
      </ul>
      <p className="m-0 border-t border-[var(--rule)] px-[18px] py-2.5 text-[13px] text-[var(--ink-4)]">
        {t('familyPriceListHint')}
      </p>
    </FamilyBillingCard>
  );
};
