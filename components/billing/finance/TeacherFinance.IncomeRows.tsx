import { useLocale, useTranslations } from 'next-intl';

import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { IncomeRow } from '@/lib/services/billing/teacher-finance-views.helpers';

import { useMethodLabel } from './useMethodLabel';

type Props = { rows: IncomeRow[] };

/** Paid on · student · sale · method · amount. */
export const INCOME_TEMPLATE = '110px minmax(0, 1.2fr) minmax(0, 1.4fr) 140px 110px';

/** Paid sales as a `DataList`: columns on a computer, student + amount on a phone. */
export const TeacherFinanceIncomeRows = ({ rows }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const methodLabel = useMethodLabel();

  const columns = [
    { label: t('colPaidOn') },
    { label: t('colStudent') },
    { label: t('colSale') },
    { label: t('colMethod') },
    { label: t('colAmount'), align: 'right' as const },
  ];

  return (
    <DataList columns={columns} template={INCOME_TEMPLATE} dense>
      {rows.map((row) => {
        const day = formatBillingDay(row.day, locale);
        const amount = formatPln(row.amountCents, locale);
        return (
          <DataListRow
            key={row.id}
            template={INCOME_TEMPLATE}
            mobileMeta={`${day} · ${row.description} · ${methodLabel(row.method)}`}
            mobileSplit
            dense
            mobileTrail={<span className="text-sm font-medium tabular-nums">{amount}</span>}
          >
            <DataListCell>
              <span className="tabular-nums">{day}</span>
            </DataListCell>
            <DataListTitle>{row.studentName}</DataListTitle>
            <DataListCell>{row.description}</DataListCell>
            <DataListCell>{methodLabel(row.method)}</DataListCell>
            <DataListCell align="right">
              <span className="tabular-nums">{amount}</span>
            </DataListCell>
          </DataListRow>
        );
      })}
    </DataList>
  );
};
