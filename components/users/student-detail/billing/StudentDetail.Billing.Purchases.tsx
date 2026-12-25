'use client';

import { useLocale, useTranslations } from 'next-intl';

import { ToneBadge } from '@/components/shared/ToneBadge';
import { formatBillingDay, warsawToday } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import { isExpired, type StudentPurchase } from '@/lib/services/billing/student-billing.helpers';

import { BillingCard, BillingCardHead } from './StudentDetail.Billing.Card';
import { StudentBillingInvoice } from './StudentDetail.Billing.Invoice';
import { StudentBillingPaidActions } from './StudentDetail.Billing.PaidActions';
import { StudentBillingPendingActions } from './StudentDetail.Billing.PendingActions';
import { StudentBillingValidity } from './StudentDetail.Billing.Validity';

type Props = { purchases: StudentPurchase[]; balance: number };

const STATUS_TONE = {
  pending: 'gold',
  paid: 'success',
  cancelled: 'neutral',
  refunded: 'neutral',
} as const;

/** Sold packages, newest first: an unpaid one can be paid by hand or withdrawn, a paid one undone or refunded. */
export const StudentBillingPurchases = ({ purchases, balance }: Props) => {
  const t = useTranslations('Billing');

  return (
    <BillingCard>
      <BillingCardHead title={t('purchasesTitle')} />
      {purchases.length === 0 ? (
        <p className="px-4 py-5 text-sm text-[var(--ink-3)]">{t('purchasesEmpty')}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-[var(--rule-2)] p-0">
          {purchases.map((purchase) => (
            <PurchaseRow key={purchase.id} purchase={purchase} balance={balance} />
          ))}
        </ul>
      )}
    </BillingCard>
  );
};

const PurchaseRow = ({ purchase, balance }: { purchase: StudentPurchase; balance: number }) => {
  const t = useTranslations('Billing');
  const locale = useLocale();

  return (
    <li
      className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-[18px]"
      data-testid="purchase-row"
    >
      <div className="min-w-0 flex-1 basis-48">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-[var(--ink)]">
          {purchase.description} · {t('packageLessons', { count: purchase.lessonCount })}
          <ToneBadge tone={STATUS_TONE[purchase.status]} status={purchase.status}>
            {t(`purchaseStatus.${purchase.status}`)}
          </ToneBadge>
        </p>
        <PurchaseDates purchase={purchase} />
        <StudentBillingInvoice purchase={purchase} />
      </div>
      <span className="font-[family-name:var(--mono)] text-sm tabular-nums text-[var(--ink-2)]">
        {formatPln(purchase.amountCents, locale)}
      </span>
      {purchase.status === 'pending' && <StudentBillingPendingActions purchaseId={purchase.id} />}
      {purchase.status === 'paid' && (
        <>
          <StudentBillingPaidActions purchase={purchase} balance={balance} />
          <StudentBillingValidity purchase={purchase} />
        </>
      )}
    </li>
  );
};

/** Sold, due, paid, valid until, refunded: whatever applies to this sale. */
const PurchaseDates = ({ purchase }: { purchase: StudentPurchase }) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale);
  const facts = [t('soldOn', { date: date(purchase.createdAt) })];

  if (purchase.status === 'pending' && purchase.dueOn) {
    facts.push(t('dueOn', { date: formatBillingDay(purchase.dueOn, locale) }));
  }
  if (purchase.status === 'pending' && purchase.validDays !== null) {
    facts.push(t('validForDays', { count: purchase.validDays }));
  }
  if (purchase.paidAt) facts.push(t('paidOn', { date: date(purchase.paidAt) }));
  if (purchase.status === 'paid' && purchase.expiresOn) {
    const key = isExpired(purchase, warsawToday(new Date())) ? 'expiredAfter' : 'validUntil';
    facts.push(t(key, { date: formatBillingDay(purchase.expiresOn, locale) }));
  }
  if (purchase.refundedCents !== null) {
    facts.push(t('refundedAmount', { amount: formatPln(purchase.refundedCents, locale) }));
  }
  return <p className="mt-0.5 text-[13px] text-[var(--ink-4)]">{facts.join(' · ')}</p>;
};
