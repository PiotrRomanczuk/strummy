'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { cancelPackagePurchase, markPackagePurchasePaid } from '@/app/actions/billing-purchases';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { Button } from '@/components/ui/button';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import { MANUAL_PAYMENT_METHODS, type ManualPaymentMethod } from '@/schemas/BillingSchema';

import { BillingCard, BillingCardHead } from './StudentDetail.Billing.Card';
import { StudentBillingInvoice } from './StudentDetail.Billing.Invoice';

type Props = { purchases: StudentPurchase[] };

const STATUS_TONE = { pending: 'gold', paid: 'success', cancelled: 'neutral' } as const;

/** Sold packages, newest first. An unpaid one can be paid by hand or withdrawn. */
export const StudentBillingPurchases = ({ purchases }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale);

  return (
    <BillingCard>
      <BillingCardHead title={t('purchasesTitle')} />
      {purchases.length === 0 ? (
        <p className="px-4 py-5 text-sm text-[var(--ink-3)]">{t('purchasesEmpty')}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-[var(--rule-2)] p-0">
          {purchases.map((purchase) => (
            <li
              key={purchase.id}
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
                <p className="mt-0.5 text-[13px] text-[var(--ink-4)]">
                  {t('soldOn', { date: date(purchase.createdAt) })}
                  {purchase.status === 'pending' &&
                    purchase.dueOn &&
                    ` · ${t('dueOn', { date: formatBillingDay(purchase.dueOn, locale) })}`}
                  {purchase.status === 'paid' &&
                    purchase.paidAt &&
                    ` · ${t('paidOn', { date: date(purchase.paidAt) })}`}
                </p>
                <StudentBillingInvoice purchase={purchase} />
              </div>
              <span className="font-[family-name:var(--mono)] text-sm tabular-nums text-[var(--ink-2)]">
                {formatPln(purchase.amountCents, locale)}
              </span>
              {purchase.status === 'pending' && <PendingActions purchaseId={purchase.id} />}
            </li>
          ))}
        </ul>
      )}
    </BillingCard>
  );
};

/** "Wpłata" with how the money came, and "Anuluj" for a package never paid. */
const PendingActions = ({ purchaseId }: { purchaseId: string }) => {
  const t = useTranslations('Billing');
  const router = useRouter();
  const [method, setMethod] = useState<ManualPaymentMethod>('transfer');
  const [hasFailed, setHasFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  // A click before hydration would be lost silently; the buttons wait for React.
  const isHydrated = useIsHydrated();

  const run = (action: () => Promise<{ purchaseId: string } | { error: string }>) => {
    setHasFailed(false);
    startTransition(async () => {
      const result = await action();
      if ('error' in result) {
        setHasFailed(true);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <PaymentMethodSelect value={method} onChange={setMethod} />
      <Button
        size="sm"
        disabled={isPending || !isHydrated}
        onClick={() => run(() => markPackagePurchasePaid({ purchaseId, method }))}
        data-testid="purchase-mark-paid"
      >
        {t('markPaid')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={isPending || !isHydrated}
        onClick={() => run(() => cancelPackagePurchase({ purchaseId }))}
        data-testid="purchase-cancel"
      >
        {t('cancelPurchase')}
      </Button>
      {hasFailed && (
        <p role="alert" className="w-full text-sm text-[var(--danger)]">
          {t('saveFailed')}
        </p>
      )}
    </div>
  );
};

const PaymentMethodSelect = ({
  value,
  onChange,
}: {
  value: ManualPaymentMethod;
  onChange: (method: ManualPaymentMethod) => void;
}) => {
  const t = useTranslations('Billing');
  return (
    <select
      aria-label={t('paymentMethodLabel')}
      className="h-8 w-32 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-2 text-sm text-[var(--ink)] dark:bg-input/30"
      value={value}
      onChange={(e) => onChange(e.target.value as ManualPaymentMethod)}
    >
      {MANUAL_PAYMENT_METHODS.map((method) => (
        <option key={method} value={method}>
          {t(`paymentMethod.${method}`)}
        </option>
      ))}
    </select>
  );
};
