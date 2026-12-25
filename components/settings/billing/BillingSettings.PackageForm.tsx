'use client';

import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import { centsToPlnInput } from '@/lib/services/billing/package-price';
import type { LessonPackage } from '@/lib/services/billing/billing-queries';

import { usePackageForm } from './usePackageForm';

type Props = {
  /** The package being edited; absent for a new one. */
  pkg?: LessonPackage;
  /** Called after a save and when the teacher cancels. */
  onDone?: () => void;
};

const Field = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
  <div className="grid content-start gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
  </div>
);

const ValidDaysField = ({ id, value }: { id: string; value: number | null }) => {
  const t = useTranslations('Billing');
  return (
    <Field id={id} label={t('validDaysLabel')}>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={1095}
        name="validDays"
        defaultValue={value ?? ''}
      />
    </Field>
  );
};

/** Name, number of lessons, price and validity of one package: add or edit, in a highlighted row. */
export const BillingSettingsPackageForm = ({ pkg, onDone }: Props) => {
  const t = useTranslations('Billing');
  const formId = useId();
  const { error, clearError, isPending, submit } = usePackageForm(pkg, onDone);
  const isHydrated = useIsHydrated();

  return (
    <form
      onSubmit={submit}
      className="grid gap-3"
      data-testid={pkg ? 'package-edit-form' : 'package-add-form'}
    >
      <p className="m-0 font-mono text-[11px] font-medium uppercase tracking-[.14em] text-[var(--gold-2)]">
        {pkg ? t('editTitle') : t('addTitle')}
      </p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_110px_110px_120px] sm:items-start">
        <Field id={`${formId}-name`} label={t('nameLabel')}>
          <Input
            id={`${formId}-name`}
            name="name"
            defaultValue={pkg?.name ?? ''}
            placeholder={t('namePlaceholder')}
            maxLength={80}
            required
          />
        </Field>
        <Field id={`${formId}-count`} label={t('lessonCountLabel')}>
          <Input
            id={`${formId}-count`}
            type="number"
            inputMode="numeric"
            min={1}
            max={100}
            name="lessonCount"
            defaultValue={pkg?.lessonCount ?? 4}
            required
          />
        </Field>
        <Field id={`${formId}-price`} label={t('priceLabel')}>
          <Input
            id={`${formId}-price`}
            inputMode="decimal"
            name="price"
            defaultValue={pkg ? centsToPlnInput(pkg.priceCents) : ''}
            onChange={clearError}
            placeholder="480"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${formId}-price-error` : undefined}
            required
          />
        </Field>
        <ValidDaysField id={`${formId}-valid`} value={pkg?.validDays ?? null} />
      </div>
      <p className="m-0 text-[12.5px] text-muted-foreground">{t('validDaysHint')}</p>
      {error && (
        <p id={`${formId}-price-error`} role="alert" className="m-0 text-[12.5px] text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone} disabled={isPending}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isPending || !isHydrated}>
          {pkg ? t('save') : t('add')}
        </Button>
      </div>
    </form>
  );
};
