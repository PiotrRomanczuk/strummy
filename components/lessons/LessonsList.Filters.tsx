import Link from 'next/link';
import { ArrowUpDown } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import type { LessonsBreakdown } from '@/lib/services/lessons-queries';
import { lessonStatusLabel } from '@/lib/services/lessons-queries';
import { cn } from '@/lib/utils';

import { LessonsYearSelect } from './LessonsList.YearSelect';
import {
  STATUS_KEYS,
  buildHref,
  toggleStatus,
  type LessonsListFilters,
} from './lessons-list.helpers';

/** Small uppercase kicker used above titles and in the filter row. */
export const EYEBROW_CLASS =
  'font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]';

const CHIP_BASE =
  'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] no-underline focus-visible:outline-2 focus-visible:outline-[var(--gold)] max-md:min-h-11';

/**
 * Design v2 1a filter row: status chips with counts, a spacer, the year select
 * and the sort toggle — one line. No status param means every status is on, so
 * toggling a chip from that state switches just that one off.
 */
export const LessonsFilterBar = async ({
  breakdown,
  filters,
  years,
}: {
  breakdown: LessonsBreakdown;
  filters: LessonsListFilters;
  years: number[];
}) => {
  const t = await getTranslations('Lessons');
  const activeStatuses = filters.statuses.length > 0 ? filters.statuses : [...STATUS_KEYS];

  const yearOptions = [
    { value: '', label: t('filterAll'), href: buildHref({ year: undefined }, filters) },
    ...years.map((y) => ({
      value: String(y),
      label: String(y),
      href: buildHref({ year: y }, filters),
    })),
  ];
  const nextSort = filters.sort === 'oldest' ? 'newest' : 'oldest';

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="lessons-filters">
      {STATUS_KEYS.map((k) => {
        const isActive = activeStatuses.includes(k);
        return (
          <Link
            key={k}
            href={buildHref({ statuses: toggleStatus(activeStatuses, k) }, filters)}
            role="button"
            aria-pressed={isActive}
            className={cn(
              CHIP_BASE,
              isActive
                ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--ink-4)]'
            )}
          >
            {lessonStatusLabel(k, t)}
            {/* Explicit space keeps the accessible name from running together. */}{' '}
            <span className="font-[family-name:var(--mono)] text-[11.5px] opacity-80">
              · {breakdown.byStatus[k] ?? 0}
            </span>
          </Link>
        );
      })}
      <span className="grow" />
      <LessonsYearSelect
        value={filters.year !== undefined ? String(filters.year) : ''}
        options={yearOptions}
        label={t('filterYear')}
      />
      <Link
        prefetch={false}
        href={buildHref({ sort: nextSort, flat: true }, filters)}
        className="inline-flex h-[34px] items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 text-[13px] text-[var(--ink-2)] no-underline hover:border-[var(--ink-4)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
      >
        <ArrowUpDown className="size-3" strokeWidth={1.6} aria-hidden="true" />
        {filters.sort === 'oldest' ? t('sortOldestFirst') : t('sortNewestFirst')}
      </Link>
    </div>
  );
};
