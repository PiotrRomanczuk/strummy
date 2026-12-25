import { getTranslations } from 'next-intl/server';

import { LandingCountUp } from './motion/LandingCountUp';

/** Sidebar, page header and stat tiles of the hero's mock dashboard (decorative). */
export const HeroSidebar = () => (
  <aside
    aria-hidden
    className="hidden w-11 shrink-0 flex-col items-center gap-2.5 border-r border-[var(--rule)] bg-[var(--paper)] py-3 sm:flex"
  >
    {Array.from({ length: 6 }, (_, i) => (
      <span
        key={i}
        className="size-[22px] rounded-md border-[1.5px] border-[var(--rule)] first:border-[var(--gold)] first:bg-[var(--gold)]"
      />
    ))}
  </aside>
);

export const HeroTopbar = async () => {
  const t = await getTranslations('Landing.heroDashboard');
  const chrome = await getTranslations('Landing.heroDashboardChrome');

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('date')}
        </div>
        <div className="font-[family-name:var(--serif)] text-2xl leading-tight tracking-[-0.02em]">
          {t('greetingPrefix')}
          <em className="text-[var(--gold-2)]">{t('greetingName')}</em>
          {t('greetingSuffix')}
        </div>
      </div>
      <div className="hidden items-center gap-2 text-[11px] font-medium sm:flex">
        <span className="rounded-full bg-[var(--gold-tint)] px-2.5 py-1 text-[var(--gold-2)]">
          {chrome('week')}
        </span>
        <span className="rounded-md bg-[var(--ink)] px-3 py-1.5 text-[var(--paper)]">
          {chrome('newLesson')}
        </span>
      </div>
    </div>
  );
};

export const HeroStatsRow = async () => {
  const t = await getTranslations('Landing.heroDashboardChrome');

  const stats = [
    { label: t('statsLessonsToday'), value: 3, sub: t('statsLessonsTodaySub') },
    { label: t('statsActiveStudents'), value: 27, sub: t('statsActiveStudentsSub') },
    { label: t('statsStudioStreak'), value: 11, sub: t('statsStudioStreakSub') },
  ];

  return (
    <div className="mt-4 hidden grid-cols-3 gap-2.5 sm:grid">
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3.5 py-3 text-[11px] text-[var(--ink-4)]"
        >
          <div className="font-medium uppercase tracking-[.1em]">{s.label}</div>
          <div className="mt-1.5 font-[family-name:var(--serif)] text-[28px] leading-none text-[var(--ink)]">
            <LandingCountUp value={s.value} />
          </div>
          <div className="mt-1.5">{s.sub}</div>
        </div>
      ))}
    </div>
  );
};
