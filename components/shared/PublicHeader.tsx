import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { LanguageToggle } from '@/components/layout/LanguageToggle';
import { PickMark } from '@/components/shared/BrandMark';

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]';
const LINK = `inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-1 md:px-2 text-[13.5px] font-medium text-[var(--ink-2)] no-underline hover:text-[var(--ink)] ${FOCUS}`;
const BUTTON = `inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border px-2 md:px-3 text-[12.5px] font-medium no-underline md:min-h-9 ${FOCUS}`;
const BUTTON_TONES = {
  secondary:
    'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-2)] hover:border-[var(--ink-4)]',
  primary: 'border-transparent bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--ink-2)]',
};

export type PublicHeaderProps = {
  isSignedIn: boolean;
  /** Page-specific wording; defaults come from `PublicHeader.*`. */
  labels?: Partial<Record<'signIn' | 'demo' | 'studio', string>>;
  /** Prefix of the `data-testid`s: `<prefix>-home`, `-signin`, `-demo`, `-studio`. */
  testIdPrefix?: string;
  showLanguage?: boolean;
  /** Fill of the demo / dashboard button. */
  tone?: 'primary' | 'secondary';
  /** Documents offer only the sign-in. */
  showDemo?: boolean;
  /** `false` where the page has its own single action above everything else. */
  showSignIn?: boolean;
  /** For a page that exists in one language: a disabled switch with this hint. */
  fixedLanguage?: { code: string; hint: string };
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
  tone = 'secondary',
  showDemo = true,
  showSignIn = true,
  fixedLanguage,
}: PublicHeaderProps) => {
  const t = useTranslations('PublicHeader');
  const button = `${BUTTON} ${BUTTON_TONES[tone]}`;
  const isCrowded = !isSignedIn && showSignIn && showDemo;

  return (
    <header
      data-testid={`${testIdPrefix}-header`}
      className="sticky top-0 z-10 flex h-[60px] items-center gap-1.5 border-b border-[var(--rule)] bg-[var(--paper)] px-3 md:gap-4 md:px-8"
    >
      <Link
        href="/"
        data-testid={`${testIdPrefix}-home`}
        className={`flex min-h-11 items-center gap-2 rounded-lg font-[family-name:var(--serif)] text-[17px] md:text-[19px] font-medium tracking-[-0.01em] text-[var(--ink)] no-underline ${FOCUS}`}
      >
        <span className="flex size-6 items-center justify-center rounded-[7px] bg-[var(--gold)]">
          <PickMark size={18} stroke="var(--on-accent)" />
        </span>
        {/* With two ways in there is no room for the name on a narrow phone. */}
        <span className={isCrowded ? 'max-[399px]:sr-only' : undefined}>Strummy</span>
      </Link>

      <nav className="ml-auto flex items-center gap-1.5 md:gap-4">
        {fixedLanguage ? (
          <span title={fixedLanguage.hint}>
            <button
              type="button"
              disabled
              aria-label={fixedLanguage.hint}
              className="h-9 min-w-9 rounded-full border border-[var(--rule)] px-3 text-[12.5px] font-medium text-[var(--ink-4)] disabled:cursor-not-allowed"
            >
              {fixedLanguage.code}
            </button>
          </span>
        ) : (
          showLanguage && <LanguageToggle />
        )}
        {isSignedIn ? (
          <Link href="/dashboard" data-testid={`${testIdPrefix}-studio`} className={button}>
            {labels?.studio ?? t('studio')}
          </Link>
        ) : (
          <>
            {showSignIn && (
              <Link href="/sign-in" data-testid={`${testIdPrefix}-signin`} className={LINK}>
                {labels?.signIn ?? t('signIn')}
              </Link>
            )}
            {showDemo && (
              <Link
                href="/sign-in?demo=true"
                data-testid={`${testIdPrefix}-demo`}
                className={button}
              >
                {labels?.demo ?? t('demo')}
              </Link>
            )}
          </>
        )}
      </nav>
    </header>
  );
};
