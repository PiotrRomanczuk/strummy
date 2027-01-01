'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { cancelPackagePurchase, markPackagePurchasePaid } from '@/app/actions/billing-purchases';
import { Button } from '@/components/ui/button';
import { MANUAL_PAYMENT_METHODS, type ManualPaymentMethod } from '@/schemas/BillingSchema';

import { useBillingAction } from './useBillingAction';

/** "Wpłata" with how the money came, and "Anuluj" for a package never paid. */
export const StudentBillingPendingActions = ({ purchaseId }: { purchaseId: string }) => {
  const t = useTranslations('Billing');
  const [method, setMethod] = useState<ManualPaymentMethod>('transfer');
  const { run, hasFailed, isBusy } = useBillingAction();

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <PaymentMethodSelect value={method} onChange={setMethod} />
      <Button
        size="sm"
        disabled={isBusy}
        onClick={() => run(() => markPackagePurchasePaid({ purchaseId, method }))}
        data-testid="purchase-mark-paid"
      >
        {t('markPaid')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={isBusy}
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
