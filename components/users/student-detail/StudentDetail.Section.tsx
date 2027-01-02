import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Card of one tab of the student card, design v2 1c: bordered, a header with
 * the title (and a one-line subtitle), an optional action on the right.
 * Client-safe on purpose — the tab bodies are client components.
 */
export const TabCard = ({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) => (
  <section className="overflow-hidden rounded-xl border border-[var(--rule)] bg-[var(--card)] shadow-[var(--shadow-sm)]">
    <header className="flex items-start justify-between gap-3 border-b border-[var(--rule)] px-4 py-3.5 md:px-5 md:py-4">
      <div className="min-w-0">
        {/* Focusable from code only: where the focus goes when a row removes itself. */}
        <h2
          tabIndex={-1}
          className="m-0 outline-none font-[family-name:var(--serif)] text-lg font-medium leading-snug text-[var(--ink)]"
        >
          {title}
        </h2>
        {subtitle && <p className="m-0 mt-0.5 text-[13px] text-[var(--ink-4)]">{subtitle}</p>}
      </div>
      {action}
    </header>
    {children}
  </section>
);

/** "Zaplanuj lekcję →" style link in a card header or an empty state. */
export const TabLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link
    href={href}
    className="whitespace-nowrap text-[13px] font-medium text-[var(--gold-2)] no-underline hover:underline"
  >
    {children}
  </Link>
);

/** Empty state of a tab: italic serif line, optionally followed by one action. */
export const TabEmpty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-7 text-center">
    <p className="m-0 font-[family-name:var(--serif)] text-sm italic text-[var(--ink-4)]">
      {children}
    </p>
    {action}
  </div>
);

/** Row of a list inside a `TabCard`; the last one has no rule under it. */
export const TAB_ROW_CLASS =
  'flex items-center gap-3 border-b border-[var(--rule)] px-4 py-3 last:border-b-0 md:px-5';

/** "8 gru" / "Dec 8" — the year is left out, the list is recent history. */
export const formatShortDate = (iso: string | null, locale = 'en'): string => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(locale.startsWith('en') ? 'en-US' : locale, {
    month: 'short',
    day: 'numeric',
  });
};
