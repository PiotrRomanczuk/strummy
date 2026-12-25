import { useLocale, useTranslations } from 'next-intl';

import {
  DataList,
  DataListCell,
  DataListRow,
  DataListTitle,
  type DataListColumn,
} from '@/components/shared/DataList';
import type { PriceListItem } from '@/lib/services/billing/family-billing-queries';
import { formatPln } from '@/lib/services/billing/package-price';

import { FamilyBillingCard } from './FamilyBilling.Card';

const PRICE_TEMPLATE = '1fr 130px';

type Props = { priceList: PriceListItem[] };

/** The teacher's packages at this student's price. Read-only: the teacher issues a package. */
export const FamilyBillingPriceList = ({ priceList }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  if (priceList.length === 0) return null;

  const columns: DataListColumn[] = [
    { label: t('familyColPackage') },
    { label: t('familyColAmount'), align: 'right' },
  ];

  return (
    <FamilyBillingCard
      title={t('familyPriceListEyebrow')}
      aside={t('familyPriceListTitle')}
      isFlush
    >
      <DataList columns={columns} template={PRICE_TEMPLATE} dense>
        {priceList.map((item) => (
          <DataListRow
            key={item.id}
            template={PRICE_TEMPLATE}
            mobileSplit
            dense
            mobileTrail={
              <span className="text-sm tabular-nums">{formatPln(item.priceCents, locale)}</span>
            }
          >
            <DataListTitle isWrapped>
              {item.name} · {t('packageLessons', { count: item.lessonCount })}
              {item.validDays !== null && ` · ${t('validForDays', { count: item.validDays })}`}
            </DataListTitle>
            <DataListCell align="right">{formatPln(item.priceCents, locale)}</DataListCell>
          </DataListRow>
        ))}
      </DataList>
      <p className="m-0 pt-2.5 text-[13px] text-[var(--ink-4)]">{t('familyPriceListHint')}</p>
    </FamilyBillingCard>
  );
};
