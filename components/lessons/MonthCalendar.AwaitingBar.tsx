import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

/** Phone bar "N lessons to confirm" (staff): jumps to the attendance section. Hidden at zero. */
export const MonthCalendarAwaitingBar = async ({
  count,
  href,
}: {
  count: number;
  href: string;
}) => {
  if (count === 0) return null;
  const t = await getTranslations('Calendar');
  return (
    <div
      data-testid="calendar-awaiting-bar"
      className="mt-4 flex items-center justify-between gap-3 rounded-[10px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3.5 py-2.5 text-sm text-[var(--ink)] md:hidden"
    >
      <b className="font-semibold">{t('awaitingBar', { count })}</b>
      <Link
        href={href}
        className="shrink-0 text-[13px] font-medium text-[var(--gold-ink)] no-underline"
      >
        {t('awaitingBarAction')}
      </Link>
    </div>
  );
};
