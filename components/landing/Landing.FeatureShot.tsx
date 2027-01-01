import { getTranslations } from 'next-intl/server';

import { SAMPLE_STUDENTS } from './landing.data';
import { FeatureShotPanels } from './Landing.FeatureShot.Panels';
import { BrowserFrame } from './Landing.frames';
import { HealthDot, SampleAvatar } from './Landing.primitives';
import { LandingCountUp } from './motion/LandingCountUp';

const STATS = [
  { key: 'Songs', value: 14 },
  { key: 'Practice', value: 11 },
  { key: 'Lessons', value: 48 },
  { key: 'Skill', value: 62 },
] as const;

/** Static mock of the student-profile screen for feature row 01. */
export const FeatureShotStudent = async () => {
  const s = SAMPLE_STUDENTS[0];
  const t = await getTranslations('Landing.featureShot');

  return (
    <BrowserFrame url="strummy.online/dashboard/users">
      <div className="overflow-hidden bg-[var(--ivory)] p-4 text-left text-xs leading-snug sm:px-5">
        <div className="mb-2.5 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]">
          {t('studentsLabel')}
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SampleAvatar s={s} size={48} />
          <div className="min-w-0 flex-1">
            <div className="font-[family-name:var(--serif)] text-2xl tracking-[-0.02em]">
              {s.name}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-[var(--ink-3)]">
              <HealthDot health={s.health} /> {t('excellentLabel')}
              <span>· {t('yearsWithYou')}</span>
              <span>· {t('nextLesson')}</span>
            </div>
          </div>
          <div className="hidden gap-2 text-[11px] sm:flex">
            <span className="rounded-md border border-[var(--rule)] bg-[var(--card)] px-3 py-1.5">
              {t('messageButton')}
            </span>
            <span className="rounded-md bg-[var(--ink)] px-3 py-1.5 text-[var(--paper)]">
              {t('addLessonButton')}
            </span>
          </div>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {STATS.map((stat) => (
            <div
              key={stat.key}
              className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] px-3 py-2.5 text-[11px] text-[var(--ink-4)]"
            >
              <div className="uppercase tracking-[.1em]">{t(`stats${stat.key}Label`)}</div>
              <div className="font-[family-name:var(--serif)] text-[22px] leading-none text-[var(--ink)]">
                <LandingCountUp value={stat.value} />
              </div>
              <div>{t(`stats${stat.key}Sub`)}</div>
            </div>
          ))}
        </div>

        <FeatureShotPanels />
      </div>
    </BrowserFrame>
  );
};
