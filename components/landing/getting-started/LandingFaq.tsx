import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Display, LandingContainer, SectionKicker } from '../Landing.primitives';
import { LandingReveal } from '../Landing.Reveal';

const QUESTIONS = [1, 2, 3, 4, 5, 6] as const;

/**
 * "Questions": what a new teacher asks before writing in. Every answer is
 * open on the page (no accordion), so it reads without JavaScript; the facts
 * come from the beta notice, which the last line links to.
 */
export const LandingFaq = async () => {
  const t = await getTranslations('Landing.faq');

  return (
    <div
      id="faq"
      className="scroll-mt-20 border-y border-[var(--rule)] bg-[var(--paper)] py-16 min-[861px]:py-24"
    >
      <LandingContainer>
        <LandingReveal>
          <div className="mb-6 max-w-[720px]">
            <SectionKicker>{t('kicker')}</SectionKicker>
            <Display>
              {t('headlinePrefix')}
              <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
              {t('headlineSuffix')}
            </Display>
          </div>
        </LandingReveal>
        <LandingReveal>
          <dl className="m-0 grid gap-x-14 border-b border-[var(--rule)] min-[861px]:grid-cols-2">
            {QUESTIONS.map((n) => (
              <div key={n} className="border-t border-[var(--rule)] py-5">
                <dt className="font-[family-name:var(--serif)] text-xl tracking-[-0.01em] text-[var(--ink)]">
                  {t(`q${n}`)}
                </dt>
                <dd className="m-0 mt-2 max-w-[560px] text-pretty text-[15px] leading-relaxed text-[var(--ink-2)]">
                  {t(`a${n}`)}
                </dd>
              </div>
            ))}
          </dl>
          <Link
            href="/beta"
            className="mt-5 inline-flex items-center text-sm text-[var(--ink-2)] underline max-md:min-h-11"
          >
            {t('more')}
          </Link>
        </LandingReveal>
      </LandingContainer>
    </div>
  );
};
