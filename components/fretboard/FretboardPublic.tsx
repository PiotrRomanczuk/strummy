'use client';

import { useTranslations } from 'next-intl';

import { Fretboard } from './Fretboard';
import { FretboardPublicCta } from './FretboardPublic.Cta';
import { FretboardPublicHeader } from './FretboardPublic.Header';

/**
 * The free, signed-out home of the fretboard explorer.
 *
 * Same board as `/dashboard/fretboard` — not a cut-down copy — wrapped in the
 * chrome a visitor with no account needs: who made this, what it is, and one
 * way in afterwards. Nothing here is gated: a tool that argues for the product
 * has to be the whole tool.
 */
export const FretboardPublic = ({
  isSignedIn = false,
  showLanguage = true,
}: {
  isSignedIn?: boolean;
  showLanguage?: boolean;
}) => {
  const t = useTranslations('FretboardPublic');

  return (
    <div className="min-h-screen bg-[var(--ivory)] text-[var(--ink)]" data-testid="fbp-page">
      <FretboardPublicHeader isSignedIn={isSignedIn} showLanguage={showLanguage} />

      <section className="mx-auto max-w-[1440px] px-4 pt-6 md:px-8 md:pt-9">
        <span
          data-testid="fbp-badge"
          className="inline-block rounded-full bg-[var(--gold-tint)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--gold-2)]"
        >
          {t('badge')}
        </span>
        <h1
          data-testid="fbp-heading"
          className="mt-3 mb-0 font-[family-name:var(--serif)] text-[28px] leading-[1.04] font-normal tracking-[-0.03em] md:text-[40px]"
        >
          {t('heading')}
        </h1>
        <p
          data-testid="fbp-lede"
          className="mt-2.5 mb-0 max-w-[760px] text-[15px] leading-relaxed text-[var(--ink-3)] md:text-[15.5px]"
        >
          {t('lede')}
        </p>
      </section>

      <div className="pb-10">
        <Fretboard variant="public" />
      </div>

      <FretboardPublicCta isSignedIn={isSignedIn} />

      <footer
        data-testid="fbp-footer"
        className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-2 px-4 pt-3.5 pb-10 text-xs text-[var(--ink-4)] md:px-8"
      >
        <span>{t('footer')}</span>
        <span>strummy.online</span>
      </footer>
    </div>
  );
};
