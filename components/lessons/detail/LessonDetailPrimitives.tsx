import type { ReactNode } from 'react';

import { lessonMono, lessonSerif } from './lesson-detail.styles';

// Lesson status labels and colours live in `lib/services/lessons-queries`
// (one source for the list and the detail page).

export const formatLong = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

export const formatShortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const Card = ({ children }: { children: ReactNode }) => (
  <div className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)] shadow-[var(--shadow-sm)]">
    {children}
  </div>
);

/** Claude Design `CardHeader`: no rule underneath, ink-4 eyebrow, 20px serif title. */
export const CardHeader = ({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: ReactNode;
  action?: ReactNode;
}) => (
  <div className="flex items-end justify-between gap-3 px-6 pb-3 pt-5">
    <div>
      <div
        className={`${lessonMono} text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]`}
      >
        {eyebrow}
      </div>
      <div className={`${lessonSerif} mt-0.5 text-xl font-normal tracking-[-0.01em]`}>{title}</div>
    </div>
    {action}
  </div>
);

export const InfoRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[88px_1fr] items-center gap-3">
    <div className={`${lessonMono} text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]`}>
      {label}
    </div>
    <div>{children}</div>
  </div>
);
