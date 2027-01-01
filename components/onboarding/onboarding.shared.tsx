/**
 * Presentational form primitives for the onboarding wizard.
 * Client-safe: no server-only imports, so client steps can render them freely.
 * Styled with Tailwind and the project tokens.
 */
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export const OnbHeader = ({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: string;
}) => (
  <div className="mb-7">
    <div className="font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
      {eyebrow}
    </div>
    <h1 className="mb-1.5 mt-1.5 font-[family-name:var(--serif)] text-[25px] font-normal leading-[1.12] tracking-[-0.02em] lg:text-[32px]">
      {title}
    </h1>
    {sub && (
      <p className="m-0 max-w-[520px] text-[14px] leading-normal text-[var(--ink-3)]">{sub}</p>
    )}
  </div>
);

/** A question above a control group (design v2 `onb-q`): label plus a muted hint. */
export const OnbQuestion = ({ label, hint }: { label: string; hint?: string }) => (
  <div className="mb-2.5 mt-[22px] first:mt-0 text-[13px] font-medium text-[var(--ink)]">
    {label}
    {hint && <span className="ml-1.5 font-normal text-[var(--ink-4)]">{hint}</span>}
  </div>
);

export const OnbField = ({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) => (
  <div className="mb-[18px]">
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <span className="font-[family-name:var(--mono)] text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ink-3)]">
        {label}
      </span>
      {hint && (
        <span className="font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
          {hint}
        </span>
      )}
    </div>
    {children}
  </div>
);

const CONTROL =
  'box-border w-full rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3.5 py-3 font-[family-name:var(--sans)] text-[15px] text-[var(--ink)] outline-none transition-colors placeholder:text-[var(--ink-4)] hover:border-[var(--ink-4)] focus-visible:border-[var(--gold)] focus-visible:ring-[3px] focus-visible:ring-[var(--gold-tint)]';

export const OnbInput = ({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className={cn(CONTROL, className)} />
);

export const OnbTextArea = ({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea {...props} className={cn(CONTROL, 'min-h-[88px] resize-y', className)} />
);

export const OnbSelect = ({
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className={cn(CONTROL, className)}>
    {props.children}
  </select>
);
