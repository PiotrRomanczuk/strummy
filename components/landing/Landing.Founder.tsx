import Image from 'next/image';
import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';
import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';
import { LandingInView } from './motion/LandingInView';

// Five stave lines under the quote draw themselves from the left, top to bottom.
const STAVE_DELAY = [
  'delay-[200ms] motion-reduce:delay-0',
  'delay-[320ms] motion-reduce:delay-0',
  'delay-[440ms] motion-reduce:delay-0',
  'delay-[560ms] motion-reduce:delay-0',
  'delay-[680ms] motion-reduce:delay-0',
];

const Stave = () => (
  <div aria-hidden className="mt-4 grid max-w-[640px] gap-[5px]">
    {STAVE_DELAY.map((delay) => (
      <span
        key={delay}
        className={cn(
          'block h-px origin-left scale-x-0 bg-[var(--gold-dim)] transition-transform duration-[900ms] ease-out',
          'group-data-[inview=true]/inview:scale-x-100',
          delay
        )}
      />
    ))}
  </div>
);

/** Founder story — portrait + first-person quote. On a phone the text comes first. */
export const FounderStory = async () => {
  const t = await getTranslations('Landing.founder');

  return (
    <div className="border-y border-[var(--rule)] bg-[var(--paper)] py-16 min-[861px]:py-24">
      <LandingContainer>
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 min-[861px]:grid-cols-[300px_minmax(0,1fr)] min-[861px]:gap-12">
          <LandingReveal delay={0.12}>
            <LandingInView>
              <SectionKicker>{t('kicker')}</SectionKicker>
              <Display className="mb-4">
                {t('headlinePrefix')}
                <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
                {t('headlineSuffix')}
              </Display>
              <p className="m-0 max-w-[640px] text-pretty font-[family-name:var(--serif)] text-lg italic leading-relaxed text-[var(--ink-2)]">
                {t('quote')}
              </p>
              <Stave />
              <p className="mt-4 mb-0 text-sm text-[var(--ink-3)]">
                <b className="font-medium text-[var(--ink-2)]">Piotr</b>
                {t('bylineSuffix')}
              </p>
            </LandingInView>
          </LandingReveal>

          {/* `order` sits on the wrapper: it is the grid item, not the reveal's child. */}
          <div className="w-full max-w-[300px] min-[861px]:-order-1">
            <LandingReveal>
              <LandingInView className="relative aspect-[4/5] overflow-hidden rounded-[14px] border border-[var(--rule)]">
                <Image
                  src="/landing/founder.jpg"
                  alt={t('photoAlt')}
                  fill
                  sizes="300px"
                  className="scale-110 object-cover transition-transform duration-[1600ms] ease-out group-data-[inview=true]/inview:scale-100"
                />
              </LandingInView>
              <div className="mt-2 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.08em] text-[var(--ink-4)]">
                {t('location')}
              </div>
            </LandingReveal>
          </div>
        </div>
      </LandingContainer>
    </div>
  );
};
