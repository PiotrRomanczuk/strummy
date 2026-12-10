'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { setLessonPackageActive } from '@/app/actions/billing-settings';
import EmptyState from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { LessonPackage } from '@/lib/services/billing/billing-queries';

import { BillingSettingsPackageForm } from './BillingSettings.PackageForm';
import { BillingSettingsPackageRow } from './BillingSettings.PackageRow';

type Props = { packages: LessonPackage[] };

const ROW = 'px-5 py-3.5';
const HIGHLIGHT = 'bg-[var(--gold-tint)]';

/** The price list: every package with edit and on/off; the form opens in the row. */
export const BillingSettingsPackages = ({ packages }: Props) => {
  const t = useTranslations('Billing');
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [hasToggleFailed, setHasToggleFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const toggle = (pkg: LessonPackage) => {
    setHasToggleFailed(false);
    startTransition(async () => {
      const result = await setLessonPackageActive(pkg.id, !pkg.isActive);
      if ('error' in result) {
        setHasToggleFailed(true);
        return;
      }
      router.refresh();
    });
  };

  const openAdd = () => {
    setEditingId(null);
    setIsAdding(true);
  };

  return (
    <section data-testid="billing-packages" className="grid gap-4">
      {hasToggleFailed && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {t('saveFailed')}
        </p>
      )}
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b border-border px-5 py-4">
          <CardDescription className="font-mono text-[11px] font-medium uppercase tracking-[.14em] text-[var(--gold-2)]">
            {t('priceListEyebrow')}
          </CardDescription>
          <CardTitle className="font-[family-name:var(--serif)] text-[22px] font-normal tracking-[-0.02em]">
            {t('priceListTitle')}
          </CardTitle>
          {!isAdding && (
            <CardAction>
              <Button size="sm" variant="secondary" onClick={openAdd}>
                {t('newPackage')}
              </Button>
            </CardAction>
          )}
        </CardHeader>

        {packages.length === 0 && !isAdding && (
          <EmptyState
            title={t('emptyTitle')}
            description={t('emptyDescription')}
            action={{ label: t('newPackage'), onClick: openAdd }}
          />
        )}

        <ul className="m-0 list-none divide-y divide-border p-0">
          {packages.map((pkg) => (
            <li
              key={pkg.id}
              className={`${ROW} ${editingId === pkg.id ? HIGHLIGHT : ''}`}
              data-testid="billing-package-row"
            >
              {editingId === pkg.id ? (
                <BillingSettingsPackageForm pkg={pkg} onDone={() => setEditingId(null)} />
              ) : (
                <BillingSettingsPackageRow
                  pkg={pkg}
                  isPending={isPending}
                  onEdit={() => {
                    setIsAdding(false);
                    setEditingId(pkg.id);
                  }}
                  onToggle={() => toggle(pkg)}
                />
              )}
            </li>
          ))}
          {isAdding && (
            <li className={`${ROW} ${HIGHLIGHT}`}>
              <BillingSettingsPackageForm onDone={() => setIsAdding(false)} />
            </li>
          )}
        </ul>
      </Card>
    </section>
  );
};
