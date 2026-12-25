'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { setPackageExpiry } from '@/app/actions/billing-validity';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import { warsawToday } from '@/lib/services/billing/billing-dates';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';

import { useBillingAction } from './useBillingAction';

type Props = { purchase: StudentPurchase };

/** "Zmień ważność" of a paid package sold with a limit: another last day, or none. */
export const StudentBillingValidity = ({ purchase }: Props) => {
  const t = useTranslations('Billing');
  const isHydrated = useIsHydrated();
  const [isOpen, setIsOpen] = useState(false);
  if (purchase.validDays === null && purchase.expiresOn === null) return null;

  if (isOpen) return <ValidityForm purchase={purchase} onClose={() => setIsOpen(false)} />;
  return (
    <Button size="sm" variant="ghost" disabled={!isHydrated} onClick={() => setIsOpen(true)}>
      {t('changeValidity')}
    </Button>
  );
};

const ValidityForm = ({ purchase, onClose }: Props & { onClose: () => void }) => {
  const t = useTranslations('Billing');
  const { run, hasFailed, isBusy } = useBillingAction();
  const inputId = `validity-${purchase.id}`;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const expiresOn = String(new FormData(event.currentTarget).get('expiresOn') ?? '');
    run(() => setPackageExpiry({ purchaseId: purchase.id, expiresOn }), onClose);
  };

  return (
    <form onSubmit={submit} className="grid w-full gap-2" data-testid="package-validity-form">
      <Label htmlFor={inputId}>{t('validityLabel')}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={inputId}
          name="expiresOn"
          type="date"
          className="w-44"
          min={purchase.paidAt ? warsawToday(new Date(purchase.paidAt)) : undefined}
          defaultValue={purchase.expiresOn ?? ''}
        />
        <Button type="submit" size="sm" disabled={isBusy}>
          {t('save')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {t('cancel')}
        </Button>
      </div>
      <p className="text-[12.5px] text-[var(--ink-4)]">{t('validityHint')}</p>
      {hasFailed && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {t('saveFailed')}
        </p>
      )}
    </form>
  );
};
