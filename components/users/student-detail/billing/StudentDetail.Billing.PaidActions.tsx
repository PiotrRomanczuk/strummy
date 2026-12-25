'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { refundPackagePurchase, undoPackagePayment } from '@/app/actions/billing-corrections';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { warsawToday } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import {
  canUndoPayment,
  isExpired,
  refundPreview,
  type StudentPurchase,
} from '@/lib/services/billing/student-billing.helpers';

import { useBillingAction } from './useBillingAction';

type Props = { purchase: StudentPurchase; balance: number };

/** A paid sale: take back a payment recorded by mistake, or refund the lessons still left. */
export const StudentBillingPaidActions = ({ purchase, balance }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const [asking, setAsking] = useState<'undo' | 'refund' | null>(null);
  const { run, hasFailed, isBusy } = useBillingAction();
  const refund = isExpired(purchase, warsawToday(new Date()))
    ? null
    : refundPreview(purchase, balance);
  const canUndo = canUndoPayment(purchase);
  if (!canUndo && !refund) return null;

  const purchaseId = purchase.id;
  const confirm = () =>
    run(
      () =>
        asking === 'undo'
          ? undoPackagePayment({ purchaseId })
          : refundPackagePurchase({ purchaseId }),
      () => setAsking(null)
    );
  const refundText = refund
    ? t('refundBody', { count: refund.lessons, amount: formatPln(refund.cents, locale) })
    : '';

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      {canUndo && (
        <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setAsking('undo')}>
          {t('undoPayment')}
        </Button>
      )}
      {refund && (
        <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => setAsking('refund')}>
          {t('refund')}
        </Button>
      )}
      <ConfirmDialog
        isOpen={asking !== null}
        title={t(asking === 'refund' ? 'refundTitle' : 'undoPaymentTitle')}
        body={asking === 'refund' ? refundText : t('undoPaymentBody')}
        note={asking === 'refund' && purchase.invoiceNumber ? t('refundInvoiceNote') : null}
        action={t(asking === 'refund' ? 'refund' : 'undoPayment')}
        hasFailed={hasFailed}
        isBusy={isBusy}
        onConfirm={confirm}
        onClose={() => setAsking(null)}
      />
    </div>
  );
};

type ConfirmProps = {
  isOpen: boolean;
  title: string;
  body: string;
  note: string | null;
  action: string;
  hasFailed: boolean;
  isBusy: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

const ConfirmDialog = ({ isOpen, title, body, note, action, ...state }: ConfirmProps) => {
  const t = useTranslations('Billing');
  return (
    <AlertDialog open={isOpen} onOpenChange={(next) => !next && !state.isBusy && state.onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {body}
            {note && ` ${note}`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {state.hasFailed && (
          <p role="alert" className="text-sm text-destructive">
            {t('saveFailed')}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={state.isBusy}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={state.isBusy}
            onClick={(event) => {
              event.preventDefault();
              state.onConfirm();
            }}
          >
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
