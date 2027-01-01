import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { LanguageToggle } from '@/components/layout/LanguageToggle';
import { Button } from '@/components/ui/button';
import { LandingMenu } from './Landing.Menu';
import { Wordmark } from './Landing.primitives';
import { LandingNavShell } from './motion/LandingNavShell';

const LINK =
  'whitespace-nowrap text-[13px] text-[var(--ink-3)] no-underline hover:text-[var(--ink)]';

/**
 * Sticky, blurred top bar that shrinks once the page is scrolled. Below 861px the links and
 * language move into `LandingMenu`; sign-in stays in the bar, down to 320px.
 */
export const LandingNav = async () => {
  const t = await getTranslations('Landing.nav');

  const anchors = [
    { label: t('features'), href: '#features' },
    { label: t('howItWorks'), href: '#how-it-works' },
    { label: t('forTeachers'), href: '#for-teachers' },
  ];

  return (
    <LandingNavShell>
      <div className="mx-auto flex h-16 max-w-[1440px] transition-[height] duration-300 group-data-[scrolled=true]/nav:h-12 items-center gap-2 px-3 min-[440px]:gap-3 min-[440px]:px-5 min-[861px]:gap-6 min-[861px]:px-12">
        <Wordmark textClassName="max-[399px]:sr-only" />
        <div className="flex-1" />
        <nav className="hidden items-center gap-6 min-[861px]:flex">
          {anchors.map((a) => (
            <a key={a.href} href={a.href} className={LINK}>
              {a.label}
            </a>
          ))}
        </nav>
        <div className="hidden min-[861px]:block">
          <LanguageToggle />
        </div>
        <Link href="/sign-in" className={`inline-flex min-h-11 items-center ${LINK}`}>
          {t('signIn')}
        </Link>
        {/* `?demo=true` is what starts the demo; without it this is just "Sign in". */}
        <Button asChild size="sm">
          <Link href="/sign-in?demo=true" data-testid="landing-nav-demo">
            {t('getStarted')}
          </Link>
        </Button>
        <LandingMenu anchors={anchors} />
      </div>
    </LandingNavShell>
  );
};
