import { useLocale, useTranslations } from 'next-intl';

import { DataList, DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { DueSale } from '@/lib/services/billing/teacher-finance.helpers';

import { studentHref, warsawDay } from './teacher-finance.helpers';

type Props = { rows: DueSale[] };

/** Student · sale · amount · deadline. A column (e.g. invoice number) is added here and in the cells below. */
export const DUE_TEMPLATE = 'minmax(0, 1.2fr) minmax(0, 1.5fr) 110px 230px';

/** Unpaid sales as a `DataList`: columns on a computer, a title + meta line on a phone. */
export const TeacherFinanceDueRows = ({ rows }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();

  const columns = [
    { label: t('colStudent') },
    { label: t('colSale') },
    { label: t('colAmount'), align: 'right' as const },
    { label: t('colDue') },
  ];

  return (
    <DataList columns={columns} template={DUE_TEMPLATE} dense>
      {rows.map((row) => {
        const due = row.dueOn ? formatBillingDay(row.dueOn, locale) : t('noDeadline');
        const amount = formatPln(row.amountCents, locale);
        const overdue = row.isOverdue ? (
          <StatusBadge
            status={t('daysOverdue', { days: row.daysOverdue })}
            tone="danger"
            className="ml-2"
          />
        ) : null;

        return (
          <DataListRow
            key={row.id}
            template={DUE_TEMPLATE}
            href={studentHref(row.studentId)}
            label={`${t('openStudent')}: ${row.studentName}`}
            mobileMeta={`${row.description} · ${due}`}
            mobileSplit
            dense
            mobileTrail={
              <span className="flex flex-col items-end gap-1 tabular-nums">
                <span className="text-sm font-medium">{amount}</span>
                {overdue}
              </span>
            }
          >
            <DataListTitle>{row.studentName}</DataListTitle>
            <DataListCell>
              {row.description}
              <span className="block text-xs text-[var(--ink-4)]">
                {t('soldOn', { date: warsawDay(row.createdAt, locale) })}
              </span>
            </DataListCell>
            <DataListCell align="right">
              <span className="tabular-nums">{amount}</span>
            </DataListCell>
            <DataListCell>
              {due}
              {overdue}
            </DataListCell>
          </DataListRow>
        );
      })}
    </DataList>
  );
};
