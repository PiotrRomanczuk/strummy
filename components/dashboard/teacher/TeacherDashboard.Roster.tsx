'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import type { StudioHealth, StudioStudent } from '@/lib/services/teacher-dashboard-studio-queries';
import { cn } from '@/lib/utils';

import { formatClock, levelLabel } from './teacher-format.helpers';

type Sort = 'health' | 'recent' | 'az';

const ROWS_SHOWN = 6;

const HEALTH_DOT: Record<StudioHealth, string> = {
  good: 'bg-[var(--success)]',
  needs_attention: 'bg-[var(--gold)]',
  at_risk: 'bg-[var(--danger)]',
};
const HEALTH_RANK: Record<StudioHealth, number> = { at_risk: 0, needs_attention: 1, good: 2 };
const HEALTH_KEY = {
  good: 'healthOk',
  needs_attention: 'healthWatch',
  at_risk: 'healthAtRisk',
} as const;

const nextLabel = (
  iso: string | null,
  now: Date,
  locale: string
): { text: string; isToday: boolean } => {
  if (!iso) return { text: '—', isToday: false };
  const d = new Date(iso);
  const isToday = d.toDateString() === now.toDateString();
  const dateLocale = locale.startsWith('en') ? 'en-US' : locale;
  return {
    text: isToday
      ? formatClock(iso, locale)
      : d.toLocaleDateString(dateLocale, { month: 'short', day: 'numeric' }),
    isToday,
  };
};

const sorters: Record<Sort, (a: StudioStudent, b: StudioStudent) => number> = {
  health: (a, b) => HEALTH_RANK[a.health] - HEALTH_RANK[b.health],
  recent: (a, b) => (a.daysSincePractice ?? 1e9) - (b.daysSincePractice ?? 1e9),
  az: (a, b) => (a.name ?? '').localeCompare(b.name ?? ''),
};

/** "Studio": the six students who need a look first, sortable, with a link to all of them. */
export const StudioRosterCard = ({
  total,
  rows,
  now,
}: {
  total: number;
  rows: StudioStudent[];
  /** Server render time — a client `new Date()` would drift from the SSR'd labels. */
  now: Date;
}) => {
  const t = useTranslations('TeacherHome');
  const locale = useLocale();
  const [sort, setSort] = useState<Sort>('health');
  const shown = [...rows].sort(sorters[sort]).slice(0, ROWS_SHOWN);
  const sorts: [Sort, string][] = [
    ['health', t('sortHealth')],
    ['recent', t('sortRecent')],
    ['az', t('sortAz')],
  ];

  return (
    <section className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)] shadow-[var(--shadow-sm)]">
      <div className="flex flex-wrap items-start justify-between gap-2 px-[18px] pb-2 pt-4">
        <div>
          <h2 className="m-0 font-[family-name:var(--serif)] text-lg font-normal">{t('studio')}</h2>
          <div className="text-[12.5px] text-[var(--ink-3)]">
            {t('activeStudents', { count: total })}
          </div>
        </div>
        <div className="flex gap-1">
          {sorts.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={sort === key}
              onClick={() => setSort(key)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-[11.5px] max-md:min-h-11 max-md:min-w-11',
                sort === key
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                  : 'border-[var(--rule)] text-[var(--ink-3)]'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 && (
        <EmptyState
          variant="table-cell"
          title={t('emptyStudioTitle')}
          description={t('emptyStudioHint')}
          action={{ label: `+ ${t('addStudent')}`, href: '/dashboard/users/new' }}
        />
      )}
      {shown.map((s) => {
        const next = nextLabel(s.nextLessonAt, now, locale);
        const practice =
          s.daysSincePractice == null
            ? t('noPractice')
            : t('daysAgo', { days: s.daysSincePractice });
        return (
          <Link
            prefetch={false}
            key={s.studentId}
            href={`/dashboard/users/${s.studentId}`}
            data-testid="roster-row"
            className="ui-row flex items-center gap-3 border-t border-[var(--rule-2)] px-[18px] py-2.5 text-[var(--ink)] no-underline"
          >
            <StudentInitials name={s.name} email={s.email} color={s.color} size={26} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full', HEALTH_DOT[s.health])}
                />
                <b className="min-w-0 truncate text-[13px] font-semibold">{s.name ?? s.email}</b>
                <span className="sr-only">{t(HEALTH_KEY[s.health])}</span>
              </div>
              <div className="truncate text-[12px] text-[var(--ink-3)]">
                {[
                  s.level ? levelLabel(t, s.level) : null,
                  t('songCount', { count: s.songs }),
                  practice,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
            <span
              className={cn(
                'shrink-0 font-[family-name:var(--mono)] text-[11px]',
                next.isToday ? 'font-medium text-[var(--gold-ink)]' : 'text-[var(--ink-3)]'
              )}
            >
              {next.text}
            </span>
          </Link>
        );
      })}
      {shown.length > 0 && (
        <div className="border-t border-[var(--rule-2)] px-[18px] py-2.5 text-center">
          <Link
            prefetch={false}
            href="/dashboard/users"
            className="text-[13px] font-medium text-[var(--gold-ink)] no-underline hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"
          >
            {t('allStudents', { count: total })}
          </Link>
        </div>
      )}
    </section>
  );
};
