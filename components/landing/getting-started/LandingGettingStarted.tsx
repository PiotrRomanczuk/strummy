import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { ArrowRight, Display, LandingContainer, SectionKicker } from '../Landing.primitives';
import { LandingReveal } from '../Landing.Reveal';

const STEPS = [1, 2, 3] as const;

type Step = (typeof STEPS)[number];

const StepCard = async ({ step }: { step: Step }) => {
  const t = await getTranslations('Landing.gettingStarted');

  return (
    <div className="h-full rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-6">
      <div className="font-[family-name:var(--mono)] text-[13px] tracking-[.1em] text-[var(--gold-2)]">
        0{step}
      </div>
      <h3 className="mt-3 mb-0 font-[family-name:var(--serif)] text-[22px] font-normal tracking-[-0.02em]">
        {t(`step${step}Title`)}
      </h3>
      <p className="mt-3 mb-0 text-pretty text-[14.5px] leading-relaxed text-[var(--ink-3)]">
        {t(`step${step}Body`)}
      </p>
    </div>
  );
};

/**
 * "Getting started": what happens between the contact form and the first
 * lesson. There is no self-service sign-up, so the page says so plainly.
 */
export const LandingGettingStarted = async () => {
  const t = await getTranslations('Landing.gettingStarted');
  const cta = await getTranslations('Landing.finalCta');

  return (
    <div id="getting-started" className="scroll-mt-20 py-16 min-[861px]:py-24">
      <LandingContainer>
        <LandingReveal>
          <div className="mb-10 max-w-[720px]">
            <SectionKicker>{t('kicker')}</SectionKicker>
            <Display className="mb-4">
              {t('headlinePrefix')}
              <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
              {t('headlineSuffix')}
            </Display>
            <p className="m-0 max-w-[560px] text-base leading-relaxed text-[var(--ink-3)]">
              {t('subheadline')}
            </p>
          </div>
        </LandingReveal>
        <LandingReveal>
          <ol className="m-0 grid list-none gap-5 p-0 min-[861px]:grid-cols-3">
            {STEPS.map((step) => (
              <li key={step}>
                <StepCard step={step} />
              </li>
            ))}
          </ol>
        </LandingReveal>
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button asChild size="lg">
            <Link href="/for-teachers">
              {cta('getStarted')}
              <ArrowRight />
            </Link>
          </Button>
          <span className="text-[13px] text-[var(--ink-3)]">{t('note')}</span>
        </div>
      </LandingContainer>
    </div>
  );
};
