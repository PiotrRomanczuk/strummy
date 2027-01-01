'use client';

import * as React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';

import { PickMark } from '@/components/shared/BrandMark';
import { cn } from '@/lib/utils';

interface AuthLayoutProps {
  children: React.ReactNode;
  className?: string;
  /** Target of the link on the right of the top bar (default: the landing page). */
  backHref?: string;
  /** Label of that link (default: "Strona główna"). */
  backLabel?: string;
  /** Set to false when the back link is a sign-out route: a prefetch would run it. */
  backPrefetch?: boolean;
  /** Small status in the middle of the top bar (the database badge on sign-in). */
  headerSlot?: React.ReactNode;
}

/** Faint five-line staff behind the card, from the Claude Design auth screens. */
const StaffLines = () => (
  <svg
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 h-full w-full"
    preserveAspectRatio="none"
    viewBox="0 0 100 100"
  >
    {[0, 1].map((block) =>
      [0, 1, 2, 3, 4].map((line) => (
        <line
          key={`${block}-${line}`}
          x1="0"
          x2="100"
          y1={14 + block * 48 + line * 4}
          y2={14 + block * 48 + line * 4}
          stroke="var(--rule-2)"
          strokeWidth="0.15"
          vectorEffect="non-scaling-stroke"
        />
      ))
    )}
  </svg>
);

/**
 * Design v2 account layout: top bar (logo → `/`, back link on the right) over
 * one 440 px card. Shared by every auth page; on a phone the card spans the
 * screen with 16 px padding.
 */
function AuthLayout({
  children,
  className,
  backHref = '/',
  backLabel,
  backPrefetch,
  headerSlot,
}: AuthLayoutProps) {
  const t = useTranslations('Auth');
  return (
    <div className="relative flex min-h-screen w-full flex-col bg-[var(--ivory)] font-[family-name:var(--sans)] text-[var(--ink)]">
      <StaffLines />
      <header className="relative z-10 flex flex-wrap items-center justify-between px-4 py-2 sm:flex-nowrap sm:px-8 sm:py-5">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 no-underline"
          data-testid="auth-logo"
        >
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-[var(--gold)] to-[var(--gold-2)] text-[var(--card)] shadow-[inset_0_-1px_0_rgba(0,0,0,.15)]">
            <PickMark size={18} stroke="currentColor" />
          </span>
          <span className="font-[family-name:var(--serif)] text-[21px] font-medium tracking-[-0.01em] text-[var(--ink)]">
            Strummy
          </span>
        </Link>
        {headerSlot && (
          // On a phone the status takes its own line under the logo instead of overlapping it.
          <div className="flex min-w-0 justify-center max-sm:order-last max-sm:basis-full">
            {headerSlot}
          </div>
        )}
        <Link
          href={backHref}
          prefetch={backPrefetch}
          className="flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-[var(--ink-3)] no-underline hover:text-[var(--ink)]"
          data-testid="auth-back-link"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{backLabel ?? t('backToHome')}</span>
        </Link>
      </header>

      <main className="relative z-10 flex flex-1 items-start justify-center px-4 pb-10 pt-2 sm:items-center sm:pb-14">
        <div
          className={cn(
            'flex w-full max-w-[440px] flex-col gap-5 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-5 py-7 shadow-[0_24px_60px_-28px_color-mix(in_srgb,var(--ink)_22%,transparent)] sm:px-9 sm:py-10',
            className
          )}
        >
          {children}
        </div>
      </main>
    </div>
  );
}

interface AuthHeaderProps {
  title: React.ReactNode;
  subtitle?: string;
  /** Mono eyebrow above the title ("Witaj ponownie"). */
  eyebrow?: string;
}

/** Optional eyebrow, serif H1 (callers italicise the accent word) and a muted line. */
function AuthHeader({ title, subtitle, eyebrow }: AuthHeaderProps) {
  return (
    <div>
      {eyebrow && (
        <div className="mb-1.5 font-mono text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]">
          {eyebrow}
        </div>
      )}
      <h1 className="m-0 mb-2 font-[family-name:var(--serif)] text-[26px] font-normal leading-[1.12] tracking-[-0.02em] sm:text-[30px]">
        {title}
      </h1>
      {subtitle && (
        <p className="m-0 text-[13.5px] leading-[1.55] text-[var(--ink-3)]">{subtitle}</p>
      )}
    </div>
  );
}

/** "— LUB —" rule between auth methods. */
function AuthDivider({ text }: { text?: string }) {
  const t = useTranslations('Auth');
  return (
    <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]">
      <span className="h-px flex-1 bg-[var(--rule)]" />
      <span>{text ?? t('or')}</span>
      <span className="h-px flex-1 bg-[var(--rule)]" />
    </div>
  );
}

/** Accent word in an auth title: "Zaloguj *się*." */
const AuthAccent = ({ children }: { children: React.ReactNode }) => (
  <em className="italic text-[var(--gold-2)]">{children}</em>
);

export { AuthLayout, AuthHeader, AuthDivider, AuthAccent };
