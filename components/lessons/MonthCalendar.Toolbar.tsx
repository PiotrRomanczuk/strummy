import Link from 'next/link';
import { addMonths, format, subMonths } from 'date-fns';

import { Button } from '@/components/ui/button';

const monthParam = (d: Date): string => format(d, 'yyyy-MM');

/** "October 2026" / "Październik 2026": Intl knows the stand-alone month form. */
const monthTitle = (d: Date, locale: string): string => {
  const text = new Intl.DateTimeFormat(locale.startsWith('en') ? 'en-US' : locale, {
    month: 'long',
    year: 'numeric',
  }).format(d);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
};

const NAV = 'min-w-9 px-2.5';

/** Month title with "‹ Today ›"; navigation is `?month=yyyy-MM`. */
export const MonthCalendarToolbar = ({
  month,
  locale,
  labels,
}: {
  month: Date;
  locale: string;
  labels: { prev: string; today: string; next: string };
}) => (
  <div className="flex items-center justify-between gap-3 px-4 py-3">
    <h2 className="m-0 font-[family-name:var(--serif)] text-xl font-normal tracking-[-0.01em] text-[var(--ink)]">
      {monthTitle(month, locale)}
    </h2>
    <div className="flex items-center gap-1.5">
      <Button asChild variant="outline" size="sm" className={NAV}>
        <Link
          href={`/dashboard/calendar?month=${monthParam(subMonths(month, 1))}`}
          aria-label={labels.prev}
        >
          ‹
        </Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href="/dashboard/calendar">{labels.today}</Link>
      </Button>
      <Button asChild variant="outline" size="sm" className={NAV}>
        <Link
          href={`/dashboard/calendar?month=${monthParam(addMonths(month, 1))}`}
          aria-label={labels.next}
        >
          ›
        </Link>
      </Button>
    </div>
  </div>
);
