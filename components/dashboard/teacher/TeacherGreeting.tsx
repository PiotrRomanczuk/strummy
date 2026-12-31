import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { getIsoWeek } from '@/components/dashboard/topbar/topbar.helpers';

import { greetingName } from '../greeting.helpers';

import { greetingKeyFor, totalMinutesLabel } from './teacher-format.helpers';

type Props = {
  fullName: string | null;
  email: string;
  now: Date;
  /** Today's lessons without the cancelled ones. */
  stats: { count: number; totalMinutes: number };
  /** The most pressing practice gap (or null); phrased here, in the viewer's language. */
  insight?: { name: string; daysSincePractice: number | null } | null;
};

/** Design v2 greeting: dated eyebrow, "Dzień dobry, Piotrze.", one line of state, three actions. */
export const TeacherGreeting = async ({ fullName, email, now, stats, insight }: Props) => {
  const [t, locale] = await Promise.all([getTranslations('TeacherHome'), getLocale()]);
  const dateLocale = locale.startsWith('en') ? 'en-US' : locale;
  const day = now.toLocaleDateString(dateLocale, { weekday: 'long' });
  const date = now.toLocaleDateString(dateLocale, { month: 'long', day: 'numeric' });
  const first = greetingName(fullName, email);

  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <div className="mb-1.5 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('eyebrowDate', { day, date, year: now.getFullYear(), week: getIsoWeek(now) })}
        </div>
        <h1 className="m-0 break-words font-[family-name:var(--serif)] text-[38px] font-normal leading-[1.05] tracking-[-0.02em]">
          {t(greetingKeyFor(now))}, <em className="italic text-[var(--gold-ink)]">{first}</em>.
        </h1>
        <div className="mt-2 max-w-[560px] text-sm text-[var(--ink-3)]">
          {insight ? (
            <>
              <span className="font-medium text-[var(--ink)]">{insight.name}</span>{' '}
              {insight.daysSincePractice == null
                ? t('insightNoPracticeYet')
                : t('insightNoPracticeDays', { days: insight.daysSincePractice })}
            </>
          ) : stats.count === 0 ? (
            t('noLessonsToday')
          ) : (
            <>
              <span className="font-medium text-[var(--ink)]">
                {t('lessonCount', { count: stats.count })}
              </span>{' '}
              {t('todayTeaching', { total: totalMinutesLabel(stats.totalMinutes) })}
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="secondary">
          <Link prefetch={false} href="/dashboard/assignments">
            {t('assignments')}
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link prefetch={false} href="/dashboard/users/new">
            + {t('addStudent')}
          </Link>
        </Button>
        <Button asChild>
          <Link prefetch={false} href="/dashboard/lessons/new">
            + {t('newLesson')}
          </Link>
        </Button>
      </div>
    </div>
  );
};
