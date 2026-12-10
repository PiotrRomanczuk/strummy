/** Tailwind class strings shared by the admin dashboard cards (design v2, frame 1a). */
export const adminCardClass =
  'min-w-0 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] shadow-[var(--shadow-sm)]';
export const adminEyebrowClass =
  'font-mono text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]';
export const adminMonoClass = 'font-mono text-[11px] text-[var(--ink-4)]';
export const adminRowClass =
  'flex items-center gap-3 border-b border-[var(--rule)] px-5 py-2.5 last:border-b-0';
export const adminLinkClass =
  'text-[12px] text-[var(--ink-3)] no-underline hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]';

export type AdminTone = 'ok' | 'warn' | 'danger' | 'muted';
export const adminDotClass: Record<AdminTone, string> = {
  ok: 'bg-[var(--success)]',
  warn: 'bg-[var(--warn)]',
  danger: 'bg-[var(--danger)]',
  muted: 'bg-[var(--ink-4)]',
};
