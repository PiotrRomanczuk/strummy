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

import { BILLING_SELECT_CLASS, BillingCard } from './StudentDetail.Billing.Card';

type Props = { studentId: string; packages: SellablePackage[] };

/** Pick a package from the price list and sell it to this student. */
export const StudentBillingSell = ({ studentId, packages }: Props) => {
  const t = useTranslations('Billing');
  const router = useRouter();
  const [packageId, setPackageId] = useState(packages[0]?.id ?? '');
  const [hasFailed, setHasFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  // A click before hydration would be lost silently; the buttons wait for React.
  const isHydrated = useIsHydrated();

  const sell = () => {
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

  return (
    <BillingCard className="p-4 md:p-5">
      <h3 className="font-[family-name:var(--serif)] text-base font-medium text-[var(--ink)]">
        {t('sellTitle')}
      </h3>
      {packages.length === 0 ? (
        <NoPackages />
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="sell-package">{t('sellPackageLabel')}</Label>
            <PackageSelect packages={packages} value={packageId} onChange={setPackageId} />
            <p className="text-[12.5px] text-[var(--ink-4)]">{t('sellRateHint')}</p>
          </div>
          <Button
            size="sm"
            className="self-start"
            onClick={sell}
            disabled={isPending || !packageId || !isHydrated}
            data-testid="sell-package"
          >
            {t('sellAction')}
          </Button>
        </div>
      )}
      {hasFailed && <SaveFailed />}
    </BillingCard>
  );
};

const PackageSelect = ({
  packages,
  value,
  onChange,
}: {
  packages: SellablePackage[];
  value: string;
  onChange: (id: string) => void;
}) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  return (
    <select
      id="sell-package"
      className={BILLING_SELECT_CLASS}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {packages.map((pkg) => (
        <option key={pkg.id} value={pkg.id}>
          {pkg.name} · {t('packageLessons', { count: pkg.lessonCount })} ·{' '}
          {formatPln(pkg.priceCents, locale)}
        </option>
      ))}
    </select>
  );
};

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
