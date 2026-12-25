'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { createPackagePurchase } from '@/app/actions/billing-purchases';
import { Button } from '@/components/ui/button';
import { useIsHydrated } from '@/hooks/useIsHydrated';
import { Label } from '@/components/ui/label';
import { formatPln } from '@/lib/services/billing/package-price';
import type { SellablePackage } from '@/lib/services/billing/student-billing-queries';
import { FIRST_LESSON } from '@/schemas/BillingSchema';

import { BILLING_SELECT_CLASS, BillingCard } from './StudentDetail.Billing.Card';

type Props = {
  studentId: string;
  packages: SellablePackage[];
  /** Null when the first lesson has no price or was already sold. */
  firstLessonPriceCents: number | null;
  /** Nothing sold yet: the first lesson is the likely choice, so it comes first. */
  isNewBuyer: boolean;
};

/** Pick a package from the price list, or the first lesson, and sell it to this student. */
export const StudentBillingSell = ({
  studentId,
  packages,
  firstLessonPriceCents,
  isNewBuyer,
}: Props) => {
  const t = useTranslations('Billing');
  const options = useSellOptions(packages, firstLessonPriceCents, isNewBuyer);
  const [choice, setChoice] = useState('');
  // After a sale the refreshed list may no longer hold the first lesson.
  const packageId = options.some((option) => option.id === choice)
    ? choice
    : (options[0]?.id ?? '');
  const isFirstLesson = packageId === FIRST_LESSON;
  const { sell, isPending, hasFailed } = useSell(studentId);
  // A click before hydration would be lost silently; the buttons wait for React.
  const isHydrated = useIsHydrated();

  return (
    <BillingCard className="p-4 md:p-5">
      <h3 className="font-[family-name:var(--serif)] text-base font-medium text-[var(--ink)]">
        {t('sellTitle')}
      </h3>
      {options.length === 0 ? (
        <NoPackages />
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="sell-package">{t('sellPackageLabel')}</Label>
            <PackageSelect options={options} value={packageId} onChange={setChoice} />
            <p className="text-[12.5px] text-[var(--ink-4)]">
              {t(isFirstLesson ? 'sellFirstLessonHint' : 'sellRateHint')}
            </p>
          </div>
          <Button
            size="sm"
            className="self-start"
            onClick={() => sell(packageId)}
            disabled={isPending || !packageId || !isHydrated}
            data-testid="sell-package"
          >
            {t(isFirstLesson ? 'sellFirstLessonAction' : 'sellAction')}
          </Button>
        </div>
      )}
      {hasFailed && <SaveFailed />}
    </BillingCard>
  );
};

function useSell(studentId: string) {
  const router = useRouter();
  const [hasFailed, setHasFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const sell = (packageId: string) => {
    setHasFailed(false);
    startTransition(async () => {
      const result = await createPackagePurchase({ studentId, packageId });
      if ('error' in result) {
        setHasFailed(true);
        return;
      }
      router.refresh();
    });
  };
  return { sell, isPending, hasFailed };
}

type SellOption = { id: string; label: string };

function useSellOptions(
  packages: SellablePackage[],
  firstLessonPriceCents: number | null,
  isNewBuyer: boolean
): SellOption[] {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const listed = packages.map((pkg) => ({
    id: pkg.id,
    label: `${pkg.name} · ${t('packageLessons', { count: pkg.lessonCount })} · ${formatPln(pkg.priceCents, locale)}`,
  }));
  if (firstLessonPriceCents === null) return listed;
  const firstLesson = {
    id: FIRST_LESSON,
    label: `${t('sellFirstLesson')} · ${formatPln(firstLessonPriceCents, locale)}`,
  };
  return isNewBuyer ? [firstLesson, ...listed] : [...listed, firstLesson];
}

const PackageSelect = ({
  options,
  value,
  onChange,
}: {
  options: SellOption[];
  value: string;
  onChange: (id: string) => void;
}) => (
  <select
    id="sell-package"
    className={BILLING_SELECT_CLASS}
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {options.map((option) => (
      <option key={option.id} value={option.id}>
        {option.label}
      </option>
    ))}
  </select>
);

const NoPackages = () => {
  const t = useTranslations('Billing');
  return (
    <p className="mt-3 text-sm text-[var(--ink-3)]">
      {t('sellNoPackages')}{' '}
      <Link href="/dashboard/settings?tab=billing" className="underline">
        {t('sellNoPackagesLink')}
      </Link>
    </p>
  );
};

const SaveFailed = () => {
  const t = useTranslations('Billing');
  return (
    <p role="alert" className="mt-2 text-sm text-[var(--danger)]">
      {t('saveFailed')}
    </p>
  );
};
