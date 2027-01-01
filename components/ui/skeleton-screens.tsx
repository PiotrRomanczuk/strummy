import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Skeleton screens, design v2 option 1g: placeholders shaped like the content
 * they stand in for. Used by route `loading.tsx` files, which are Server
 * Components, so everything here is synchronous (`useTranslations` works in
 * both). Colours are tokens from `app/design-tokens.css` (`.theme-strummy`,
 * provided by the dashboard layout), so dark mode (1n) follows for free.
 */

function Bone({ className }: { className?: string }) {
  return <Skeleton className={cn('h-3 rounded-md bg-[var(--rule-2)]', className)} />;
}

function Shell({ children }: { children: ReactNode }) {
  const t = useTranslations('Loading');
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-6 px-4 py-6 sm:px-8">
      <span className="sr-only">{t('label')}</span>
      {children}
    </div>
  );
}

function PageHeading() {
  return (
    <div className="space-y-3">
      <Bone className="h-[26px] w-2/5" />
      <Bone className="w-3/5" />
    </div>
  );
}

const CARD = 'rounded-xl border border-[var(--rule)] bg-[var(--card)]';
const LINE_WIDTHS = ['w-[45%]', 'w-[55%]', 'w-[38%]', 'w-1/2'];

/** A list of rows: avatar + two lines (lessons, songs, students, assignments). */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Shell>
      <PageHeading />
      <div className={cn(CARD, 'divide-y divide-[var(--rule)]')}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Bone className="size-[34px] shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Bone className={LINE_WIDTHS[i % LINE_WIDTHS.length]} />
              <Bone className="w-1/4" />
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

/** A grid of cards (dashboard home, repertoire, tiles). */
export function CardGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <Shell>
      <PageHeading />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, i) => (
          <Bone key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    </Shell>
  );
}

/** One record: heading, a block of lines, and a couple of sections. */
export function DetailSkeleton() {
  return (
    <Shell>
      <PageHeading />
      <Bone className="h-10 rounded-lg" />
      {Array.from({ length: 2 }).map((_, i) => (
        <div key={i} className={cn(CARD, 'space-y-3 p-5')}>
          <Bone className="w-1/3" />
          <Bone className="w-full" />
          <Bone className="w-4/5" />
        </div>
      ))}
    </Shell>
  );
}

/** Month grid with a short agenda underneath. */
export function CalendarSkeleton() {
  return (
    <Shell>
      <div className="flex items-center justify-between">
        <Bone className="h-[26px] w-48" />
        <Bone className="h-9 w-24 rounded-lg" />
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, i) => (
          <Bone key={i} className="h-16 rounded-lg sm:h-24" />
        ))}
      </div>
    </Shell>
  );
}

/*
 * The pre-v2 page skeletons, kept as they were. Route loading.tsx files use the
 * design v2 skeletons above since 2026-12-07; nothing imports these now —
 * review before removing.
 */

/**
 * Skeleton screen for list pages (songs, lessons, users, assignments)
 */
export function ListPageSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header with search and filters */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between">
        <Skeleton className="h-10 w-full sm:w-64" />
        <div className="flex gap-2">
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-24" />
        </div>
      </div>

      {/* List items */}
      <div className="space-y-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="border rounded-lg p-4 space-y-3">
            <div className="flex justify-between items-start">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-5 w-20" />
            </div>
            <Skeleton className="h-4 w-full" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          </div>
        ))}
      </div>

      {/* Pagination */}
      <div className="flex justify-center gap-2">
        <Skeleton className="h-10 w-10" />
        <Skeleton className="h-10 w-10" />
        <Skeleton className="h-10 w-10" />
      </div>
    </div>
  );
}

/**
 * Skeleton screen for detail pages (song details, lesson details)
 */
export function DetailPageSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>

      {/* Tabs or sections */}
      <div className="flex gap-4 border-b">
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-10 w-28" />
      </div>

      {/* Content sections */}
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="border rounded-lg p-6 space-y-4">
          <Skeleton className="h-6 w-40" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton screen for dashboard homepage
 */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border rounded-lg p-6 space-y-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>

      {/* Charts/Activity sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="border rounded-lg p-6 space-y-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-64 w-full" />
          </div>
        ))}
      </div>

      {/* Recent activity */}
      <div className="border rounded-lg p-6 space-y-4">
        <Skeleton className="h-6 w-32" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4 items-center">
              <Skeleton className="h-10 w-10 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
