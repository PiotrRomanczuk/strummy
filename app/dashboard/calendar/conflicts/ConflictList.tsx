'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { ConflictCard, type Conflict } from './ConflictCard';

const BADGE = 'rounded-full px-[9px] py-[3px] text-[11.5px] font-medium';

/** Pending / resolved counters and one card per conflict; "no conflicts" when the list is empty. */
export function ConflictList({ conflicts }: { conflicts: Conflict[] }) {
  const t = useTranslations('Calendar');
  const [resolved, setResolved] = useState<Set<string>>(new Set());
  const pendingCount = conflicts.filter((c) => !resolved.has(c.id)).length;

  if (conflicts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-4 py-10 text-center">
        <div
          aria-hidden="true"
          className="grid size-[52px] place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[22px] text-[var(--gold-2)]"
        >
          ✓
        </div>
        <h2 className="m-0 font-[family-name:var(--serif)] text-xl font-normal text-[var(--ink)]">
          {t('noConflicts')}
        </h2>
        <p className="m-0 text-[13.5px] text-[var(--ink-3)]">{t('noConflictsHint')}</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard/calendar">{t('conflictsBack')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`${BADGE} bg-[var(--gold-tint)] text-[var(--gold-ink)]`}>
          {t('pendingCount', { count: pendingCount })}
        </span>
        {resolved.size > 0 && (
          <span
            className={`${BADGE} bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]`}
          >
            {t('resolvedThisSession', { count: resolved.size })}
          </span>
        )}
      </div>
      {conflicts.map((conflict) => (
        <ConflictCard
          key={conflict.id}
          conflict={conflict}
          onResolved={(id) => setResolved((prev) => new Set([...prev, id]))}
        />
      ))}
    </div>
  );
}
