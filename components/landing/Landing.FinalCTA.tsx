import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { ArrowRight, Display, LandingContainer } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';
import { LandingFretboard } from './motion/LandingFretboard';

/** Final CTA band on a gold-to-page gradient. */
export const FinalCTA = async () => {
  const t = await getTranslations('Landing.finalCta');

  return (
    <div className="group/strings border-t border-[var(--gold-dim)] bg-linear-to-b from-[var(--gold-tint)] to-[var(--ivory)] pt-12 text-center min-[861px]:pt-20">
      <LandingContainer>
        <LandingReveal>
          <div className="mx-auto max-w-[820px]">
            <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-3)]">
              {t('eyebrow')}
            </div>
            <Display sizeClass="text-[clamp(38px,5vw,64px)]" align="center" className="mt-3">
              {t('headlineLine1')} <em className="text-[var(--gold-2)]">{t('headlineLine2')}</em>
            </Display>
            <p className="mx-auto mt-4 mb-0 max-w-[560px] text-pretty text-[17px] leading-relaxed text-[var(--ink-2)]">
              {t('body')}
            </p>
            {/* No self-service sign-up: the form is the conversion step. */}
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/for-teachers">
                  {t('getStarted')}
                  <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/sign-in?demo=true">{t('seeDemo')}</Link>
              </Button>
            </div>
            {/* Existing teachers and their students still need a door. */}
            <Link
              href="/sign-in"
              data-testid="landing-sign-in"
              className="mt-4 inline-flex items-center text-sm text-[var(--ink-3)] underline max-md:min-h-11"
            >
              {t('signIn')}
            </Link>
          </div>
        </LandingReveal>
      </LandingContainer>
      <LandingFretboard className="mt-12 min-[861px]:mt-20" />
    </div>
  );
};
