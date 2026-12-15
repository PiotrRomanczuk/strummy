import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';
import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';

const ROWS = [0, 1, 2, 3, 4] as const;

// Faint diagonal staves mark the "before" card.
const STAVES =
  'bg-[repeating-linear-gradient(-45deg,transparent_0_9px,var(--rule-2)_9px_10px)] bg-[var(--paper)]';

const TimelineCard = async ({ tone }: { tone: 'before' | 'after' }) => {
  const t = await getTranslations('Landing.dayInTheLife');
  const isBefore = tone === 'before';

  return (
    <div
      className={cn(
        'h-full rounded-[14px] border border-[var(--rule)] p-6 min-[861px]:p-8',
        isBefore ? STAVES : 'bg-[var(--card)]'
      )}
    >
      <div
        className={cn(
          'font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.18em]',
          isBefore ? 'text-[var(--danger)]' : 'text-[var(--success)]'
        )}
      >
        {t(`${tone}Label`)}
      </div>
      <h3 className="mt-2 mb-5 font-[family-name:var(--serif)] text-2xl font-normal tracking-[-0.02em]">
        {t(`${tone}Headline`)}
      </h3>
      <ol className="m-0 list-none p-0">
        {ROWS.map((i) => (
          <li
            key={i}
            className="grid grid-cols-[56px_minmax(0,1fr)] gap-3 border-t border-[var(--rule)] py-3 text-sm leading-normal"
          >
            <b className="font-[family-name:var(--mono)] text-xs font-medium text-[var(--ink-4)]">
              {t(`time${i}`)}
            </b>
            <span className="text-pretty text-[var(--ink-2)]">{t(`${tone}${i}`)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
};

/** Problem → solution: the same Thursday, before and after Strummy. */
export const DayInTheLife = async () => {
  const t = await getTranslations('Landing.dayInTheLife');

  return (
    <div id="for-teachers" className="scroll-mt-20 bg-[var(--ivory)] py-16 min-[861px]:py-24">
      <LandingContainer>
        <LandingReveal>
          <div className="mb-10 max-w-[760px]">
            <SectionKicker>{t('kicker')}</SectionKicker>
            <Display className="mb-4">
              {t('headlinePrefix')}
              <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
              {t('headlineSuffix')}
            </Display>
            <p className="m-0 max-w-[640px] text-base leading-relaxed text-[var(--ink-3)]">
              {t('subheadline')}
            </p>
          </div>
        </LandingReveal>

        <div className="grid gap-5 min-[861px]:grid-cols-2">
          <LandingReveal>
            <TimelineCard tone="before" />
          </LandingReveal>
          <LandingReveal delay={0.12}>
            <TimelineCard tone="after" />
          </LandingReveal>
        </div>
      </LandingContainer>
    </div>
  );
};
