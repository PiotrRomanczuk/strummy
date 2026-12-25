'use client';

import { useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { saveBillingSettings } from '@/app/actions/billing-settings';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import type { BillingSettings } from '@/lib/services/billing/billing-queries';
import { centsToPlnInput, parsePlnToCents } from '@/lib/services/billing/package-price';

type Props = { settings: BillingSettings };

type SaveState = 'idle' | 'saved' | 'failed' | 'invalidPrice';

const Row = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
  <div className="grid gap-1.5 border-b border-border px-5 py-4 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-6">
    <Label htmlFor={id} className="sm:pt-2.5">
      {label}
    </Label>
    <div className="grid content-start gap-2">{children}</div>
  </div>
);

const FirstLessonPriceRow = ({
  priceCents,
  isInvalid,
}: {
  priceCents: number | null;
  isInvalid: boolean;
}) => {
  const t = useTranslations('Billing');
  return (
    <Row id="billing-first-lesson-price" label={t('firstLessonPriceLabel')}>
      <Input
        id="billing-first-lesson-price"
        name="firstLessonPrice"
        inputMode="decimal"
        className="sm:max-w-[140px]"
        defaultValue={priceCents === null ? '' : centsToPlnInput(priceCents)}
        aria-invalid={isInvalid || undefined}
        aria-describedby="billing-first-lesson-hint"
      />
      <p
        id="billing-first-lesson-hint"
        className="m-0 max-w-prose text-[12.5px] text-muted-foreground"
      >
        {t('firstLessonPriceHint')}
      </p>
    </Row>
  );
};

/** From which day held lessons count, how long a student has to pay, the first lesson's price. */
export const BillingSettingsTerms = ({ settings }: Props) => {
  const t = useTranslations('Billing');
  const router = useRouter();
  const isHydrated = useIsHydrated();
  const [state, setState] = useState<SaveState>('idle');
  const [isPending, startTransition] = useTransition();

  // Uncontrolled inputs, read on submit: React leaves a value typed before
  // hydration in place, where a controlled input would reset it to its state.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const firstLessonPrice = String(fields.get('firstLessonPrice') ?? '').trim();
    if (firstLessonPrice && parsePlnToCents(firstLessonPrice) === null) {
      setState('invalidPrice');
      return;
    }
    setState('idle');
    startTransition(async () => {
      const result = await saveBillingSettings({
        billingStartOn: String(fields.get('billingStartOn') ?? ''),
        paymentTermDays: String(fields.get('paymentTermDays') ?? ''),
        firstLessonPrice,
      });
      if ('error' in result) {
        setState('failed');
        return;
      }
      setState('saved');
      router.refresh();
    });
  };

  return (
    <Card className="gap-0 overflow-hidden py-0" data-testid="billing-terms">
      <CardHeader className="border-b border-border px-5 py-4">
        <CardDescription className="font-mono text-[11px] font-medium uppercase tracking-[.14em] text-[var(--gold-2)]">
          {t('termsEyebrow')}
        </CardDescription>
        <CardTitle className="font-[family-name:var(--serif)] text-[22px] font-normal tracking-[-0.02em]">
          {t('termsTitle')}
        </CardTitle>
      </CardHeader>
      <form onSubmit={submit}>
        <Row id="billing-start-on" label={t('startLabel')}>
          <Input
            id="billing-start-on"
            name="billingStartOn"
            type="date"
            className="sm:max-w-[200px]"
            defaultValue={settings.billingStartOn ?? ''}
            aria-describedby="billing-start-hint"
          />
          <p
            id="billing-start-hint"
            className="m-0 max-w-prose text-[12.5px] text-muted-foreground"
          >
            {t('startHint')}
          </p>
        </Row>
        <Row id="billing-payment-term" label={t('termLabel')}>
          <Input
            id="billing-payment-term"
            type="number"
            inputMode="numeric"
            min={0}
            max={90}
            name="paymentTermDays"
            className="sm:max-w-[100px]"
            defaultValue={settings.paymentTermDays}
            required
          />
        </Row>
        <FirstLessonPriceRow
          priceCents={settings.firstLessonPriceCents}
          isInvalid={state === 'invalidPrice'}
        />
        <div className="flex items-center justify-end gap-3 px-5 py-3.5">
          {state === 'saved' && (
            <span role="status" className="text-[13px] text-success">
              ✓ {t('saved')}
            </span>
          )}
          {(state === 'failed' || state === 'invalidPrice') && (
            <span role="alert" className="text-[13px] text-destructive">
              {t(state === 'failed' ? 'saveFailed' : 'invalidPrice')}
            </span>
          )}
          <Button type="submit" disabled={isPending || !isHydrated}>
            {t('save')}
          </Button>
        </div>
      </form>
    </Card>
  );
};
