import { getTranslations } from 'next-intl/server';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';

const FLOW = ['to_learn', 'started', 'remembered', 'mastered'] as const;

/** The status path on step 2, with "started" highlighted. */
const StatusFlow = async () => {
  const t = await getTranslations('StatusBadge.songProgress');

  return (
    <div className="mt-4 flex flex-wrap gap-1">
      {FLOW.map((status) => (
        <StatusBadge
          key={status}
          status={t(status)}
          entry={{ tone: status === 'started' ? 'gold' : 'neutral', noDot: true }}
        />
      ))}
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
        <div className="grid gap-5 min-[861px]:grid-cols-3">
          {steps.map((step, i) => (
            <LandingReveal key={step} delay={i * 0.1}>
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
                {step === 2 ? (
                  <StatusFlow />
                ) : (
                  <span className="mt-4 inline-block rounded-lg border border-[var(--rule)] px-3 py-1.5 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-2)]">
                    {t(`step${step}Chip`)}
                  </span>
                )}
              </div>
            </LandingReveal>
          ))}
        </div>
      </LandingContainer>
    </div>
  );
};
