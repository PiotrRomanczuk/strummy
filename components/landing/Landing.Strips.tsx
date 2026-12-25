import type { ReactNode } from 'react';
import { getLocale, getTranslations } from 'next-intl/server';

import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';
import { LandingCountUp } from './motion/LandingCountUp';
import { LandingIntegrationIcon } from './motion/LandingIntegrationIcon';
import { LandingInView } from './motion/LandingInView';

const INTEGRATION_NAMES = ['Google Calendar', 'Ultimate Guitar', 'Spotify', 'YouTube'];

// Re-measured 2026-08-01: 157 GitHub releases, 393 songs live in production,
// 3,845 tests across 294 suites. Rounded DOWN, so every claim stays true as the
// numbers move.
const METRICS = [
  { value: 150, suffix: '+' },
  { value: 390, suffix: '+' },
  { value: 3800, suffix: '+' },
  { value: 100, suffix: '%' },
];

const TILE = 'h-full rounded-xl border border-[var(--rule)] bg-[var(--card)] p-4';

const Column = ({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: ReactNode;
  children: ReactNode;
}) => (
  <div>
    <SectionKicker>{kicker}</SectionKicker>
    <Display sizeClass="text-[28px]">{title}</Display>
    <LandingInView className="mt-5 grid grid-cols-2 gap-2.5">{children}</LandingInView>
  </div>
);

/** "Works with" cards for the tools already integrated. */
export const IntegrationsBar = async () => {
  const t = await getTranslations('Landing.strips');

  return (
    <Column kicker={t('worksWith')} title={t('worksWithHeadline')}>
      {INTEGRATION_NAMES.map((name, i) => (
        <div key={name} className={TILE}>
          <LandingIntegrationIcon index={i} />
          <b className="block text-[15px] font-medium">{name}</b>
          <div className="mt-1 text-xs text-[var(--ink-4)]">{t(`integration${i}Sub`)}</div>
        </div>
      ))}
    </Column>
  );
};

/** Honest numbers, grouped the way the visitor's language writes them. */
export const MetricsStrip = async () => {
  const t = await getTranslations('Landing.strips');
  const locale = await getLocale();

  return (
    <Column
      kicker={t('honestNumbers')}
      title={
        <>
          {t('honestNumbersPrefix')}
          <em className="text-[var(--gold-2)]">{t('honestNumbersEmphasis')}</em>
          {t('honestNumbersSuffix')}
        </>
      }
    >
      {METRICS.map((metric, i) => (
        <div key={metric.value} className={TILE}>
          <div className="font-[family-name:var(--serif)] text-4xl leading-none tracking-[-0.03em]">
            <LandingCountUp value={metric.value} suffix={metric.suffix} locale={locale} />
          </div>
          <div className="mt-2 text-[13px] text-[var(--ink-2)]">{t(`metric${i}Label`)}</div>
          <div className="mt-1 text-[11px] text-[var(--ink-4)]">{t(`metric${i}Footnote`)}</div>
        </div>
      ))}
    </Column>
  );
};

/** Integrations and numbers side by side. */
export const LandingStrips = () => (
  <div className="border-t border-[var(--rule)] bg-[var(--ivory)] py-16 min-[861px]:py-24">
    <LandingContainer>
      <div className="grid items-start gap-12 min-[861px]:grid-cols-2 min-[861px]:gap-14">
        <LandingReveal>
          <IntegrationsBar />
        </LandingReveal>
        <LandingReveal delay={0.1}>
          <MetricsStrip />
        </LandingReveal>
      </div>
    </LandingContainer>
  </div>
);
