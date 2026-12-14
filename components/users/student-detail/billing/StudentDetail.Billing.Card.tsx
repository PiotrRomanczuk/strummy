import type { ReactNode } from 'react';

/** Design v2 1d: shared surfaces of the "Rozliczenia" tab (card, card head, alert, select). */

export const BILLING_SELECT_CLASS =
  'h-9 w-full min-w-0 rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 text-sm text-[var(--ink)] dark:bg-input/30';

export const BillingCard = ({
  children,
  className = '',
  testId,
}: {
  children: ReactNode;
  className?: string;
  testId?: string;
}) => (
  <section
    data-testid={testId}
    className={`min-w-0 overflow-hidden rounded-xl border border-[var(--rule)] bg-[var(--card)] ${className}`}
  >
    {children}
  </section>
);

/** `chd` of the design: one serif title, a rule below. */
export const BillingCardHead = ({ title }: { title: string }) => (
  <h3 className="border-b border-[var(--rule)] px-4 py-3.5 font-[family-name:var(--serif)] text-base font-medium text-[var(--ink)] md:px-[18px]">
    {title}
  </h3>
);

export const BillingEyebrow = ({ children }: { children: ReactNode }) => (
  <p className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
    {children}
  </p>
);

const ALERT_TONE = {
  gold: 'border-[color-mix(in_srgb,var(--gold)_35%,var(--gold-tint))] bg-[var(--gold-tint)] text-[var(--ink-2)]',
  danger:
    'border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_10%,var(--card))] text-[var(--danger)]',
  neutral: 'border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-2)]',
} as const;

/** `al` of the design. `danger` is announced to screen readers. */
export const BillingAlert = ({
  tone = 'neutral',
  children,
  testId,
}: {
  tone?: keyof typeof ALERT_TONE;
  children: ReactNode;
  testId?: string;
}) => (
  <div
    role={tone === 'danger' ? 'alert' : undefined}
    data-testid={testId}
    className={`rounded-[9px] border px-3.5 py-2.5 text-[13px] leading-normal ${ALERT_TONE[tone]}`}
  >
    {children}
  </div>
);
