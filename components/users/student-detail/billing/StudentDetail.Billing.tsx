'use client';

import { useTranslations } from 'next-intl';

import { balanceState } from '@/lib/services/billing/student-billing.helpers';
import type { StudentBilling } from '@/lib/services/billing/student-billing-queries';

import { StudentBillingBuyer } from './StudentDetail.Billing.Buyer';
import { BillingAlert, BillingCard, BillingEyebrow } from './StudentDetail.Billing.Card';
import { StudentBillingLedger } from './StudentDetail.Billing.Ledger';
import { StudentBillingPurchases } from './StudentDetail.Billing.Purchases';
import { StudentBillingSell } from './StudentDetail.Billing.Sell';

type Props = { studentId: string; billing: StudentBilling };

/** Teacher's "Rozliczenia" tab (design v2 1d): balance, selling a package, payments, history. */
export const StudentDetailBilling = ({ studentId, billing }: Props) => {
  const t = useTranslations('Billing');

  if (billing.hasLoadError) {
    return (
      <div className="max-w-3xl">
        <BillingAlert tone="danger" testId="student-billing-error">
          {t('loadFailed')}
        </BillingAlert>
      </div>
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4" data-testid="student-billing">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <BalanceCard balance={billing.balance} />
        <StudentBillingSell
          studentId={studentId}
          packages={billing.packages}
          firstLessonPriceCents={billing.firstLessonPriceCents}
          isNewBuyer={billing.purchases.every((sale) => sale.status === 'cancelled')}
        />
      </div>

      {!billing.isCounting && <BillingAlert tone="gold">{t('balanceNotCounting')}</BillingAlert>}

      <StudentBillingBuyer studentId={studentId} buyer={billing.buyer} />

      <StudentBillingPurchases purchases={billing.purchases} balance={billing.balance} />
      <StudentBillingLedger ledger={billing.ledger} studentId={studentId} />
    </div>
  );
};

const BalanceCard = ({ balance }: { balance: number }) => {
  const t = useTranslations('Billing');
  const state = balanceState(balance);
  return (
    <BillingCard className="p-4 md:p-5">
      <BillingEyebrow>
        {t('balanceEyebrow')} · {t('balanceTitle')}
      </BillingEyebrow>
      <p
        aria-hidden="true"
        className={`mt-2 font-[family-name:var(--serif)] text-[44px] font-medium leading-none tracking-[-0.02em] ${
          state.kind === 'due' ? 'text-[var(--danger)]' : 'text-[var(--ink)]'
        }`}
      >
        {state.kind === 'zero' ? 0 : state.lessons}
      </p>
      <p
        className={`mt-1 text-sm ${state.kind === 'due' ? 'text-[var(--danger)]' : 'text-[var(--ink-3)]'}`}
        data-testid="student-billing-balance"
        data-balance={balance}
      >
        {state.kind === 'credit' && t('balanceCredit', { count: state.lessons })}
        {state.kind === 'zero' && t('balanceZero')}
        {state.kind === 'due' && t('balanceDue', { count: state.lessons })}
      </p>
    </BillingCard>
  );
};
