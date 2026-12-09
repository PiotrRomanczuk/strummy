import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { TeacherFinance } from '@/lib/services/billing/teacher-finance.helpers';

import { studentHref, tabHref } from './teacher-finance.helpers';
import { CARD, EYEBROW } from './teacher-finance.styles';

const LIST_LIMIT = 5;

type Props = { finance: TeacherFinance };

function ListCard({
  eyebrow,
  title,
  link,
  children,
}: {
  eyebrow: string;
  title: string;
  link?: { href: string; label: string };
  children: React.ReactNode;
}) {
  return (
    <section className={CARD}>
      <header className="flex items-end justify-between gap-3 border-b border-[var(--rule)] px-5 pb-3 pt-5">
        <div>
          <p className={`m-0 ${EYEBROW}`}>{eyebrow}</p>
          <h2 className="m-0 mt-0.5 font-[var(--serif)] text-[22px] font-normal tracking-tight">
            {title}
          </h2>
        </div>
        {link && (
          <Link href={link.href} className="text-[13px] text-[var(--gold-2)] no-underline">
            {link.label}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

const ROW = 'flex items-center gap-3 px-5 py-3';

/** "Po terminie" and "Kończą się lekcje": the people the teacher has to act on first. */
export const TeacherFinanceLists = ({ finance }: Props) => {
  const t = useTranslations('TeacherFinance');
  const locale = useLocale();
  const overdue = finance.due.filter((sale) => sale.isOverdue).slice(0, LIST_LIMIT);
  const ending = finance.ending.slice(0, LIST_LIMIT);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ListCard
        eyebrow={t('overdueEyebrow')}
        title={t('overdueTitle')}
        link={{ href: tabHref('due'), label: t('overdueAll') }}
      >
        {overdue.length === 0 ? (
          <p className="m-0 px-5 py-6 text-sm italic text-[var(--ink-3)]">{t('overdueNone')}</p>
        ) : (
          <ul className="m-0 list-none divide-y divide-[var(--rule-2)] p-0">
            {overdue.map((sale) => (
              <li key={sale.id} className={ROW}>
                <StudentInitials name={sale.studentName} email={null} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-medium">{sale.studentName}</p>
                  <p className="m-0 text-[13px] text-[var(--ink-3)]">
                    {sale.dueOn
                      ? t('saleLine', {
                          description: sale.description,
                          amount: formatPln(sale.amountCents, locale),
                          date: formatBillingDay(sale.dueOn, locale),
                        })
                      : t('saleLineNoDate', {
                          description: sale.description,
                          amount: formatPln(sale.amountCents, locale),
                        })}
                  </p>
                  <p className="m-0 text-xs font-medium text-[var(--danger)]">
                    {t('daysOverdue', { days: sale.daysOverdue })}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={studentHref(sale.studentId)}>{t('openStudent')}</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </ListCard>

      <ListCard eyebrow={t('endingEyebrow')} title={t('endingTitle')}>
        {ending.length === 0 ? (
          <p className="m-0 px-5 py-6 text-sm italic text-[var(--ink-3)]">{t('endingNone')}</p>
        ) : (
          <ul className="m-0 list-none divide-y divide-[var(--rule-2)] p-0">
            {ending.map((row) => (
              <li key={row.studentId} className={ROW}>
                <StudentInitials name={row.studentName} email={null} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="m-0 truncate text-sm font-medium">{row.studentName}</p>
                  <p className="m-0 text-[13px] text-[var(--ink-3)]">
                    {row.balance < 0
                      ? t('balanceOwed', { balance: row.balance, count: -row.balance })
                      : t('balanceLeft', { count: row.balance })}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={studentHref(row.studentId)}>{t('openStudent')}</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </ListCard>
    </div>
  );
};
