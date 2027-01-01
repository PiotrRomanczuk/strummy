import type { ReactNode } from 'react';

type Props = { label: string; children: ReactNode };

/** One key/value row of a sidebar card (design v2 `c-kv`): muted label on the left, bold value on the right. */
export const SongSidebarRow = ({ label, children }: Props) => (
  <div className="flex items-baseline justify-between gap-3 border-t border-[var(--rule)] py-1.5 text-[13px] first:border-t-0">
    <span className="text-[var(--ink-4)]">{label}</span>
    <b className="text-right font-medium text-[var(--ink)]">{children}</b>
  </div>
);
