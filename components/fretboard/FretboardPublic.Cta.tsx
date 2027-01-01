import Link from 'next/link';

import { ArrowRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

const PRIMARY =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[var(--ink)] px-5 text-[14.5px] font-medium text-[var(--paper)] no-underline hover:bg-[var(--ink-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]';

/**
 * The one conversion band on the page, under the board rather than over it.
 * A visitor who scrolled past a working tool has already been sold something;
 * this only says who built it and where to go next.
 */
export const FretboardPublicCta = ({ isSignedIn }: { isSignedIn: boolean }) => {
  const t = useTranslations('FretboardPublic');

  return (
    <section
      data-testid="fbp-cta"
      className="border-y border-[var(--rule)] bg-[var(--paper)] py-10"
    >
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 md:flex-row md:items-center md:gap-8 md:px-8">
        <div className="flex-1">
          <p className="mb-3 font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.14em] text-[var(--gold-2)] uppercase">
            {t('cta.eyebrow')}
          </p>
          <h2 className="m-0 font-[family-name:var(--serif)] text-[28px] leading-[1.12] font-normal tracking-[-0.025em]">
            {t('cta.heading')}
          </h2>
          <p className="mt-3.5 max-w-[720px] text-[15.5px] leading-relaxed text-[var(--ink-3)]">
            {t('cta.body')}
          </p>
        </div>

        <div className="flex flex-col items-stretch gap-2 md:items-center">
          <Link
            href={isSignedIn ? '/dashboard' : '/sign-in?demo=true'}
            data-testid={isSignedIn ? 'fbp-cta-studio' : 'fbp-cta-demo'}
            className={PRIMARY}
          >
            {isSignedIn ? t('nav.studio') : t('cta.primary')}
            <ArrowRight size={14} aria-hidden />
          </Link>
          <Link
            href="/for-teachers"
            data-testid="fbp-cta-secondary"
            className="inline-flex min-h-11 items-center justify-center text-[13px] font-medium text-[var(--gold-2)]"
          >
            {t('cta.secondary')}
          </Link>
        </div>
      </div>
    </section>
  );
};
