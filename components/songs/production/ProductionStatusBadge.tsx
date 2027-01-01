import type { ReactNode } from 'react';

export type ProductionTone = 'neutral' | 'warn' | 'info' | 'success' | 'danger';

// Design v2 status colours: a tinted fill of the token plus the token itself as text, so dark mode follows.
const TONE: Record<ProductionTone, string> = {
  neutral: 'bg-[var(--rule-2)] text-[var(--ink-3)]',
  warn: 'bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] text-[var(--warn)]',
  info: 'bg-[color-mix(in_srgb,var(--info)_16%,transparent)] text-[var(--info)]',
  success: 'bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]',
  danger: 'bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] text-[var(--danger)]',
};

/** The small status pill of a recording or a post (design v2 `ui-chip`). */
export const ProductionStatusBadge = ({
  tone,
  children,
}: {
  tone: ProductionTone;
  children: ReactNode;
}) => (
  <span
    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}
  >
    {children}
  </span>
);
