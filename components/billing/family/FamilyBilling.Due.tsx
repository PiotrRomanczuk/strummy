import { useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';

import { FamilyBillingCard } from './FamilyBilling.Card';
import { BILLING_ROW } from './family-billing.styles';

const DueRow = ({ purchase }: { purchase: StudentPurchase }) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const newTabId = useId();

  return (
    <li className={BILLING_ROW} data-testid="family-open-purchase">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-medium text-[var(--ink)]">
          {purchase.description} · {t('packageLessons', { count: purchase.lessonCount })}
        </p>
        <p className="m-0 mt-1 text-[13px] tabular-nums text-[var(--ink-3)]">
          {formatPln(purchase.amountCents, locale)}
          {purchase.dueOn && ` · ${t('dueOn', { date: formatBillingDay(purchase.dueOn, locale) })}`}
        </p>
        {!purchase.paymentUrl && (
          <p className="m-0 mt-1.5 max-w-md text-[13px] text-[var(--ink-4)]">
            {t('familyPayOffline')}
          </p>
        )}
      </div>
      {purchase.paymentUrl && (
        <>
          <Button asChild className="w-full sm:w-auto">
            <a
              href={purchase.paymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-describedby={newTabId}
            >
              {t('familyPay')}
              <span aria-hidden="true"> ↗</span>
            </a>
          </Button>
          <span id={newTabId} className="sr-only">
            {t('familyPayNewTab')}
          </span>
        </>
      )}
    </li>
  );
};

type Props = { open: StudentPurchase[] };

/** Packages issued and not paid yet: amount, due date and — once inFakt issues one — a pay link. */
export const FamilyBillingDue = ({ open }: Props) => {
  const t = useTranslations('Billing');
  if (open.length === 0) return null;

  return (
    <FamilyBillingCard title={t('familyOpenEyebrow')} aside={t('familyOpenTitle')}>
      <ul className="m-0 list-none p-0">
        {open.map((purchase) => (
          <DueRow key={purchase.id} purchase={purchase} />
        ))}
      </ul>
    </FamilyBillingCard>
  );
};
