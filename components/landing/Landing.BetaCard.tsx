import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import { Display, LandingContainer } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';

/**
 * Beta pricing card. No version string here: it was hardcoded once and rotted,
 * and package.json's version is frozen and meaningless.
 */
export const BetaCard = async () => {
  const t = await getTranslations('Landing.betaCard');

  return (
    <div className="bg-[var(--ivory)] py-12 min-[861px]:py-16">
      <LandingContainer>
        <LandingReveal>
          <div className="flex flex-col items-start gap-6 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-6 min-[861px]:flex-row min-[861px]:items-center min-[861px]:gap-8 min-[861px]:p-9">
            <div className="flex-1">
              <span className="rounded-full bg-[var(--gold-tint)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--gold-2)]">
                {t('badge')}
              </span>
              <Display sizeClass="text-[30px]" className="mt-3 leading-[1.12]">
                {t('headline')}
              </Display>
              <p className="mt-3 mb-0 max-w-[640px] text-pretty text-[15px] leading-relaxed text-[var(--ink-3)]">
                {t('body')}
              </p>
            </div>
            <Button asChild size="lg">
              <Link href="/sign-in?demo=true">{t('startFree')}</Link>
            </Button>
          </div>
        </LandingReveal>
      </LandingContainer>
    </div>
  );
};
