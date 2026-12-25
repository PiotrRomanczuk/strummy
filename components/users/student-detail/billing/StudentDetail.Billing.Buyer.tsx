'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { saveBillingCustomer } from '@/app/actions/billing-invoices';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import type { BuyerState } from '@/lib/services/billing/student-billing-queries';

import { BillingCard, BillingCardHead } from './StudentDetail.Billing.Card';

type Props = { studentId: string; buyer: BuyerState };

/**
 * Who the student's invoices are made out to. Shown only when this
 * deployment sends invoices to inFakt; once saved, the details live in inFakt.
 */
export const StudentBillingBuyer = ({ studentId, buyer }: Props) => {
  const t = useTranslations('Billing');
  if (!buyer.isInvoicingEnabled) return null;

  return (
    <BillingCard testId="billing-buyer">
      <BillingCardHead title={t('buyerTitle')} />
      <div className="flex flex-col gap-3 px-4 py-4 md:px-[18px]">
        {buyer.isParent && (
          <p className="text-sm" data-testid="billing-buyer-parent">
            {t('buyerParent')}
          </p>
        )}
        {buyer.hasBuyer ? (
          <p className="text-sm text-[var(--ink-3)]" data-testid="billing-buyer-saved">
            {t('buyerSaved')}
          </p>
        ) : (
          <BuyerForm studentId={studentId} buyer={buyer} />
        )}
      </div>
    </BillingCard>
  );
};

const BuyerForm = ({ studentId, buyer }: Props) => {
  const t = useTranslations('Billing');
  const router = useRouter();
  const [firstName, setFirstName] = useState(buyer.firstName);
  const [lastName, setLastName] = useState(buyer.lastName);
  const [city, setCity] = useState('');
  const [hasFailed, setHasFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const isHydrated = useIsHydrated();
  const isComplete = [firstName, lastName, city].every((value) => value.trim() !== '');

  const save = () => {
    setHasFailed(false);
    startTransition(async () => {
      const result = await saveBillingCustomer({ studentId, firstName, lastName, city });
      if ('error' in result) setHasFailed(true);
      else router.refresh();
    });
  };

  const fields = [
    { id: 'buyer-first-name', label: t('buyerFirstName'), value: firstName, set: setFirstName },
    { id: 'buyer-last-name', label: t('buyerLastName'), value: lastName, set: setLastName },
    { id: 'buyer-city', label: t('buyerCity'), value: city, set: setCity },
  ];

  return (
    <div className="flex flex-col gap-3" data-testid="billing-buyer-form">
      <p className="text-sm text-[var(--ink-3)]">{t('buyerHint')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {fields.map((field) => (
          <BuyerField key={field.id} {...field} />
        ))}
      </div>
      <div>
        <Button
          onClick={save}
          disabled={isPending || !isComplete || !isHydrated}
          data-testid="billing-buyer-save"
        >
          {t('buyerSave')}
        </Button>
      </div>
      {hasFailed && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {t('buyerSaveFailed')}
        </p>
      )}
    </div>
  );
};

type FieldProps = { id: string; label: string; value: string; set: (value: string) => void };

const BuyerField = ({ id, label, value, set }: FieldProps) => (
  <div className="grid gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input id={id} value={value} maxLength={80} onChange={(e) => set(e.target.value)} />
  </div>
);
