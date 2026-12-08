import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { LanguageToggle } from '@/components/layout/LanguageToggle';
import { PickMark } from '@/components/shared/BrandMark';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]';
const LINK = `inline-flex min-h-11 items-center rounded-lg px-2 text-[13.5px] font-medium text-[var(--ink-2)] no-underline hover:text-[var(--ink)] ${FOCUS}`;
const BUTTON = `inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 text-[12.5px] font-medium text-[var(--ink-2)] no-underline hover:border-[var(--ink-4)] md:min-h-9 ${FOCUS}`;

export type PublicHeaderProps = {
  isSignedIn: boolean;
  /** Page-specific wording; defaults come from `PublicHeader.*`. */
  labels?: Partial<Record<'signIn' | 'demo' | 'studio', string>>;
  /** Prefix of the `data-testid`s: `<prefix>-home`, `-signin`, `-demo`, `-studio`. */
  testIdPrefix?: string;
  showLanguage?: boolean;
};

/**
 * The one header of the public pages: logo home, language, and one way in —
 * or back to the dashboard for a visitor who already has a session.
 */
export const PublicHeader = ({
  isSignedIn,
  labels,
  testIdPrefix = 'public',
  showLanguage = true,
}: PublicHeaderProps) => {
  const t = useTranslations('PublicHeader');

  return (
    <header
      data-testid={`${testIdPrefix}-header`}
      className="sticky top-0 z-10 flex h-[60px] items-center gap-1.5 border-b border-[var(--rule)] bg-[var(--paper)] px-3 md:gap-4 md:px-8"
    >
      <Link
        href="/"
        data-testid={`${testIdPrefix}-home`}
        className={`flex min-h-11 items-center gap-2 rounded-lg font-[family-name:var(--serif)] text-[19px] font-medium tracking-[-0.01em] text-[var(--ink)] no-underline ${FOCUS}`}
      >
        <span className="flex size-6 items-center justify-center rounded-[7px] bg-[var(--gold)]">
          <PickMark size={18} stroke="var(--on-accent)" />
        </span>
        Strummy
      </Link>

      <nav className="ml-auto flex items-center gap-1.5 md:gap-4">
        {showLanguage && <LanguageToggle />}
        {isSignedIn ? (
          <Link href="/dashboard" data-testid={`${testIdPrefix}-studio`} className={BUTTON}>
            {labels?.studio ?? t('studio')}
          </Link>
        ) : (
          <>
            <Link href="/sign-in" data-testid={`${testIdPrefix}-signin`} className={LINK}>
              {labels?.signIn ?? t('signIn')}
            </Link>
            <Link href="/sign-in?demo=true" data-testid={`${testIdPrefix}-demo`} className={BUTTON}>
              {labels?.demo ?? t('demo')}
            </Link>
          </>
        )}
      </nav>
    </header>
  );
};
