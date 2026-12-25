import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';
import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';
import { LandingInView } from './motion/LandingInView';
import { LandingScrollLine } from './motion/LandingScrollLine';
import { LandingStatusCycle } from './motion/LandingStatusCycle';

const FLOW = ['to_learn', 'started', 'remembered', 'mastered'] as const;

// The step numbers light up one after another once the cards are on screen.
const NUMBER_DELAY = ['delay-[0ms]', 'delay-[300ms]', 'delay-[600ms]'];

/** The status path on step 2: starts on "started", then the highlight walks along it. */
const StatusFlow = async () => {
  const t = await getTranslations('StatusBadge.songProgress');

  return <LandingStatusCycle labels={FLOW.map((status) => t(status))} initial={1} />;
};

type Step = 1 | 2 | 3;

const StepCard = async ({ step, index }: { step: Step; index: number }) => {
  const t = await getTranslations('Landing.howItWorks');

  return (
    <div className="h-full rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-6">
      <div
        className={cn(
          'font-[family-name:var(--mono)] text-[13px] tracking-[.1em] text-[var(--ink-4)]',
          'transition-colors duration-500 group-data-[inview=true]/inview:text-[var(--gold-2)]',
          NUMBER_DELAY[index],
          'motion-reduce:delay-0'
        )}
      >
        0{step}
      </div>
      <h3 className="mt-3 mb-0 font-[family-name:var(--serif)] text-[22px] font-normal tracking-[-0.02em]">
        {t(`step${step}Title`)}
      </h3>
      <p className="mt-3 mb-0 text-pretty text-[14.5px] leading-relaxed text-[var(--ink-3)]">
        {t(`step${step}Body`)}
      </p>
      {step === 2 ? (
        <StatusFlow />
      ) : (
        <span className="mt-4 inline-block rounded-lg border border-[var(--rule)] px-3 py-1.5 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-2)]">
          {t(`step${step}Chip`)}
        </span>
      )}
    </div>
  );
};

/** "How it works" — three numbered habit cards. */
export const HowItWorks = async () => {
  const t = await getTranslations('Landing.howItWorks');
  const steps = [1, 2, 3] as const;

  return (
    <div
      id="how-it-works"
      className="scroll-mt-20 border-y border-[var(--rule)] bg-[var(--paper)] py-16 min-[861px]:py-24"
    >
      <LandingContainer>
        <LandingReveal>
          <div className="mb-10 max-w-[720px]">
            <SectionKicker>{t('kicker')}</SectionKicker>
            <Display className="mb-4">
              {t('headlinePrefix')}
              <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
            </Display>
            <p className="m-0 max-w-[560px] text-base leading-relaxed text-[var(--ink-3)]">
              {t('subheadline')}
            </p>
          </div>
        </LandingReveal>
        <LandingInView className="relative grid gap-5 min-[861px]:grid-cols-3">
          <LandingScrollLine className="absolute inset-x-0 -top-5 hidden min-[861px]:block" />
          {steps.map((step, i) => (
            <LandingReveal key={step} delay={i * 0.1}>
              <StepCard step={step} index={i} />
            </LandingReveal>
          ))}
        </LandingInView>
      </LandingContainer>
    </div>
  );
};
