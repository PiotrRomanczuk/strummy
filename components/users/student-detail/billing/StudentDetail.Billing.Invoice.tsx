'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { retryPurchaseInvoice } from '@/app/actions/billing-invoices';
import { Button } from '@/components/ui/button';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import { decodeInvoiceError } from '@/lib/services/billing/invoice-error';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';

type Props = { purchase: StudentPurchase };

/**
 * The inFakt side of one sale: the invoice number, the payment link, or why
 * there is no invoice yet — with "Ponów" when a step failed and retrying
 * cannot issue a second document.
 */
export const StudentBillingInvoice = ({ purchase }: Props) => {
  const t = useTranslations('Billing');
  const error = decodeInvoiceError(purchase.invoiceError);
  const isFailed = purchase.invoiceStatus === 'failed';
  // `issuing` with an error: a document may exist in inFakt — checked by hand, no "Ponów".
  const isStuck = purchase.invoiceStatus === 'issuing' && error !== null;
  const hasDocument = purchase.invoiceNumber !== null;
  const isAwaitingPayment = purchase.status === 'pending' && hasDocument;

  if (purchase.invoiceStatus === 'skipped') {
    return <p className="mt-1 text-[12.5px] text-[var(--ink-4)]">{t('invoiceStatus.skipped')}</p>;
  }

  return (
    <div
      className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"
      data-testid="purchase-invoice"
    >
      <span className="font-[family-name:var(--mono)] text-[var(--ink-2)]">
        {purchase.invoiceNumber
          ? t('invoiceNumber', { number: purchase.invoiceNumber })
          : t(`invoiceStatus.${purchase.invoiceStatus}`)}
      </span>
      {isAwaitingPayment &&
        (purchase.paymentUrl ? (
          <a
            href={purchase.paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--ink)] underline underline-offset-2"
          >
            {t('invoicePayLink')}
          </a>
        ) : (
          <span className="text-[12.5px] text-[var(--ink-4)]">{t('invoiceNoLink')}</span>
        ))}
      {(isFailed || isStuck) && error && (
        <span className="text-[var(--danger)]" data-testid="purchase-invoice-error">
          {t(`invoiceError.${error.code}`, { message: error.message })}
        </span>
      )}
      {purchase.status === 'cancelled' && hasDocument && (
        <span className="text-[12.5px] text-[var(--ink-4)]">{t('invoiceLeftInInfakt')}</span>
      )}
      {isFailed && <RetryButton purchaseId={purchase.id} />}
    </div>
  );
};

const RetryButton = ({ purchaseId }: { purchaseId: string }) => {
  const t = useTranslations('Billing');
  const router = useRouter();
  const [hasFailed, setHasFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const isHydrated = useIsHydrated();

  const retry = () => {
    setHasFailed(false);
    startTransition(async () => {
      const result = await retryPurchaseInvoice({ purchaseId });
      if ('error' in result) setHasFailed(true);
      router.refresh();
    });
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={isPending || !isHydrated}
        onClick={retry}
        data-testid="purchase-invoice-retry"
      >
        {t('invoiceRetry')}
      </Button>
      {hasFailed && (
        <span role="alert" className="text-sm text-[var(--danger)]">
          {t('saveFailed')}
        </span>
      )}
    </>
  );
};
