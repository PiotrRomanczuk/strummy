import { getTranslations } from 'next-intl/server';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { getStatusEntry } from '@/lib/utils/status-dictionary';
import { HERO_AGENDA } from './landing.data';
import { HeroSidebar, HeroStatsRow, HeroTopbar } from './Landing.HeroDashboard.Chrome';
import { SampleAvatar } from './Landing.primitives';
import { LandingStagger, LandingStaggerItem } from './motion/LandingStagger';

const HeroAgenda = async () => {
  const t = await getTranslations('Landing.heroDashboard');
  const health = await getTranslations('StatusBadge.health');

  return (
    <div className="mt-3 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-4 py-3">
      <div className="flex items-end justify-between gap-2 border-b border-[var(--rule)] pb-2">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]">
            {t('agendaLabel')}
          </div>
          <div className="font-[family-name:var(--serif)] text-base">{t('agendaSummary')}</div>
        </div>
        <span className="text-[11px] text-[var(--ink-4)]">{t('openCalendar')}</span>
      </div>
      <LandingStagger>
        {HERO_AGENDA.map((lesson) => (
          <LandingStaggerItem
            key={lesson.time}
            className="flex items-center gap-2.5 border-b border-[var(--rule)] py-2.5 last:border-0"
          >
            <span className="font-[family-name:var(--mono)] font-medium">{lesson.time}</span>
            <SampleAvatar s={lesson.student} size={24} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-medium">{lesson.student.name}</div>
              <div className="truncate text-[11px] text-[var(--ink-4)]">
                {lesson.song} · {lesson.key} · {lesson.minutes} min
              </div>
            </div>
            <StatusBadge
              status={health(lesson.health)}
              entry={getStatusEntry('health', lesson.health)}
            />
          </LandingStaggerItem>
        ))}
      </LandingStagger>
    </div>
  );
};

/** Mock of the teacher dashboard (stat tiles count up, agenda rows enter in turn), sized for the hero's browser frame. */
export const HeroDashboard = () => (
  <div className="flex w-full overflow-hidden bg-[var(--ivory)] text-left text-xs leading-snug text-[var(--ink)]">
    <HeroSidebar />
    <div className="min-w-0 flex-1 p-4 sm:px-5">
      <HeroTopbar />
      <HeroStatsRow />
      <HeroAgenda />
    </div>
  </div>
);
