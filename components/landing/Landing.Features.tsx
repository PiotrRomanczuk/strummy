import type { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';
import { ScreenshotShot } from './Landing.frames';
import { FeatureShotStudent } from './Landing.FeatureShot';
import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingHoverLift, LandingReveal } from './Landing.Reveal';
import { LandingDrawnCheck } from './motion/LandingDrawnCheck';
import { LandingInView } from './motion/LandingInView';
import { LandingParallax } from './motion/LandingParallax';

const SCREENS = ['lessons', 'songs', 'fretboard'] as const;
const BULLETS = [0, 1, 2] as const;
// The bullets tick themselves off one after another once the row is on screen.
const BULLET_DELAY = [
  'delay-[300ms] motion-reduce:delay-0',
  'delay-[650ms] motion-reduce:delay-0',
  'delay-[1000ms] motion-reduce:delay-0',
];

const FeatureRow = async ({ index, shot }: { index: 0 | 1 | 2 | 3; shot: ReactNode }) => {
  const t = await getTranslations('Landing.features');

  return (
    <LandingReveal>
      <LandingInView
        amount={0.3}
        className="grid grid-cols-[minmax(0,1fr)] items-center gap-5 border-t border-[var(--rule)] py-7 min-[861px]:grid-cols-2 min-[861px]:gap-12 min-[861px]:py-10"
      >
        {/* Text comes first in the DOM so a phone always reads text → picture. */}
        <div className={cn(index % 2 === 1 && 'min-[861px]:order-2')}>
          <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.14em] text-[var(--gold-2)]">
            0{index + 1} · {t(`feature${index}Kicker`)}
          </div>
          <h3 className="mt-2 mb-2.5 font-[family-name:var(--serif)] text-[28px] font-normal leading-[1.15] tracking-[-0.02em]">
            {t(`feature${index}Title`)}
          </h3>
          <p className="m-0 max-w-[460px] text-pretty text-[15.5px] leading-relaxed text-[var(--ink-3)]">
            {t(`feature${index}Body`)}
          </p>
          <ul className="mt-3.5 mb-0 grid list-none gap-2 p-0 text-sm text-[var(--ink-2)]">
            {BULLETS.map((b) => (
              <li key={b} className="flex items-center gap-2">
                <span className="grid size-4 shrink-0 place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)]">
                  <LandingDrawnCheck
                    className="size-2.5 text-[var(--gold-2)]"
                    delay={BULLET_DELAY[b]}
                  />
                </span>
                {t(`feature${index}Bullet${b}`)}
              </li>
            ))}
          </ul>
          {index === 3 && (
            <Link
              href="/fretboard"
              className="mt-4 inline-flex items-center text-sm font-medium text-[var(--gold-2)] underline-offset-4 hover:underline max-md:min-h-11"
            >
              {t('openFretboard')}
            </Link>
          )}
        </div>
        <LandingHoverLift>
          <LandingParallax>{shot}</LandingParallax>
        </LandingHoverLift>
      </LandingInView>
    </LandingReveal>
  );
};

/** Four equal, alternating feature rows. */
export const FeatureShowcases = async () => {
  const t = await getTranslations('Landing.features');

  return (
    <div
      id="features"
      className="scroll-mt-20 border-y border-[var(--rule)] bg-[var(--paper)] py-16 min-[861px]:py-24"
    >
      <LandingContainer>
        <SectionKicker>{t('kicker')}</SectionKicker>
        <Display className="mb-8">
          {t('headlinePrefix')}
          <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
          {t('headlineSuffix')}
        </Display>
        <FeatureRow index={0} shot={<FeatureShotStudent />} />
        {SCREENS.map((screen, i) => {
          const index = (i + 1) as 1 | 2 | 3;
          return (
            <FeatureRow
              key={screen}
              index={index}
              shot={
                <ScreenshotShot
                  src={`/screenshots/${screen}.png`}
                  alt={t(`feature${index}Alt`)}
                  url={`strummy.online/dashboard/${screen}`}
                />
              }
            />
          );
        })}
      </LandingContainer>
    </div>
  );
};
