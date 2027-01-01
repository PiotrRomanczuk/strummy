import { getLocale, getTranslations } from 'next-intl/server';

import { getIsoWeek } from '@/components/dashboard/topbar/topbar.helpers';

import { greetingName } from '../greeting.helpers';
import { dateLocaleFor, greetingKeyFor } from './student-home.helpers';

type Props = { fullName: string | null; email: string; now: Date };

/**
 * Desktop page head: dated eyebrow and "Dobry wieczór, Aniu." as the page's only
 * h1. On phones the dashboard header greets instead, so this stays for screen
 * readers only.
 */
export async function StudentGreeting({ fullName, email, now }: Props) {
  const [t, locale] = await Promise.all([getTranslations('StudentHome'), getLocale()]);
  const dateLocale = dateLocaleFor(locale);
  const day = now.toLocaleDateString(dateLocale, { weekday: 'long' });
  const date = now.toLocaleDateString(dateLocale, { day: 'numeric', month: 'long' });

  return (
    <div className="mb-5 min-w-0 max-md:sr-only">
      <div className="mb-1.5 font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
        {t('eyebrowDate', { day, date, year: now.getFullYear(), week: getIsoWeek(now) })}
      </div>
      <h1 className="m-0 font-[family-name:var(--serif)] text-[38px] leading-[1.05] font-normal tracking-[-0.02em] [overflow-wrap:anywhere]">
        {t(greetingKeyFor(now))},{' '}
        <em className="text-[var(--gold-2)] italic">{greetingName(fullName, email)}</em>.
      </h1>
    </div>
  );
}
