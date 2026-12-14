import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

/**
 * Building blocks of every settings tab (design v2 "Ustawienia", 1a): a card
 * with an optional header, rows of label + field, and a footer that carries
 * the save state. A tab composes them and brings its own content; this file is
 * server-safe (no hooks), the interactive footer lives in `Settings.SaveFooter`.
 */

type CardProps = {
  /** Mono caps line above the title ("Konto", "Cennik"). */
  eyebrow?: string;
  title?: string;
  /** `danger` outlines the card in the danger colour (account deletion). */
  tone?: 'default' | 'danger';
  /** Usually `<SettingsSaveFooter />` or `<SettingsCardFooter>`. */
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function SettingsCard({
  eyebrow,
  title,
  tone = 'default',
  footer,
  className,
  children,
}: CardProps) {
  return (
    <section
      data-slot="settings-card"
      data-tone={tone}
      className={cn(
        'rounded-xl border bg-[var(--card)]',
        tone === 'danger' ? 'border-[var(--danger)]' : 'border-[var(--rule)]',
        className
      )}
    >
      {(eyebrow || title) && (
        <header className="border-b border-[var(--rule)] px-[18px] py-4">
          {eyebrow && (
            <div className="font-[family-name:var(--mono)] text-[11px] font-medium tracking-[0.14em] text-[var(--gold-2)] uppercase">
              {eyebrow}
            </div>
          )}
          {title && (
            <h2 className="m-0 mt-0.5 font-[family-name:var(--serif)] text-xl font-normal tracking-[-0.02em] text-[var(--ink)]">
              {title}
            </h2>
          )}
        </header>
      )}
      {children}
      {footer}
    </section>
  );
}

type RowProps = {
  label: string;
  /** `id` of the control the label points at. */
  htmlFor?: string;
  /** Small grey line under the label ("Nie można zmienić"). */
  hint?: string;
  required?: boolean;
  children: ReactNode;
};

/** One setting: label on the left, field on the right; the label moves above the field on a phone. */
export function SettingsRow({ label, htmlFor, hint, required, children }: RowProps) {
  return (
    <div className="grid gap-1.5 px-[18px] py-3.5 md:grid-cols-[180px_minmax(0,1fr)] md:items-center md:gap-4 [&+&]:border-t [&+&]:border-[var(--rule-2)]">
      <div>
        <Label htmlFor={htmlFor} className="text-[13px] text-[var(--ink-2)]">
          {label}
          {required && (
            <span aria-hidden="true" className="text-[var(--danger)]">
              *
            </span>
          )}
        </Label>
        {hint && <p className="m-0 mt-0.5 text-xs text-[var(--ink-4)]">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

type FooterProps = {
  /** On a phone the footer sticks to the bottom of the screen while the card is on it. */
  sticky?: boolean;
  children: ReactNode;
};

/** The strip at the bottom of a card: status on the left, action(s) on the right. */
export function SettingsCardFooter({ sticky = false, children }: FooterProps) {
  return (
    <div
      data-slot="settings-card-footer"
      className={cn(
        'flex items-center justify-end gap-3 rounded-b-xl border-t border-[var(--rule)] bg-[var(--paper)] px-[18px] py-3',
        sticky && 'max-md:sticky max-md:bottom-0 max-md:z-10'
      )}
    >
      {children}
    </div>
  );
}
