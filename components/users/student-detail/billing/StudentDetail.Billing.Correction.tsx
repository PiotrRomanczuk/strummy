'use client';

import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';

import { correctLessonBalance } from '@/app/actions/billing-corrections';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIsHydrated } from '@/hooks/useIsHydrated';

import { useBillingAction } from './useBillingAction';

type Props = { studentId: string };

/** "Popraw saldo": an opening balance from before Strummy, or a mistake, with the reason. */
export const StudentBillingCorrection = ({ studentId }: Props) => {
  const t = useTranslations('Billing');
  const isHydrated = useIsHydrated();
  const [isOpen, setIsOpen] = useState(false);

  if (isOpen) return <CorrectionForm studentId={studentId} onClose={() => setIsOpen(false)} />;
  return (
    <div className="border-b border-[var(--rule-2)] px-2 py-1.5">
      <Button size="sm" variant="ghost" disabled={!isHydrated} onClick={() => setIsOpen(true)}>
        {t('correctBalance')}
      </Button>
    </div>
  );
};

const CorrectionForm = ({ studentId, onClose }: Props & { onClose: () => void }) => {
  const t = useTranslations('Billing');
  const { run, hasFailed, isBusy } = useBillingAction();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const delta = String(fields.get('delta') ?? '');
    const note = String(fields.get('note') ?? '');
    run(() => correctLessonBalance({ studentId, delta, note }), onClose);
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 border-b border-[var(--rule-2)] px-4 py-4 md:px-[18px]"
      data-testid="balance-correction-form"
    >
      <CorrectionFields />
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={isBusy}>
          {t('save')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {t('cancel')}
        </Button>
      </div>
      {hasFailed && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {t('saveFailed')}
        </p>
      )}
    </form>
  );
};

const CorrectionFields = () => {
  const t = useTranslations('Billing');
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[120px_minmax(0,1fr)]">
        <div className="grid gap-1.5">
          <Label htmlFor="correction-delta">{t('correctionDelta')}</Label>
          <Input id="correction-delta" name="delta" type="number" min={-100} max={100} required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="correction-note">{t('correctionNote')}</Label>
          <Input id="correction-note" name="note" minLength={3} maxLength={200} required />
        </div>
      </div>
      <p className="text-[12.5px] text-[var(--ink-4)]">{t('correctionHint')}</p>
    </>
  );
};
