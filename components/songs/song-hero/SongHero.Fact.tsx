import type { ReactNode } from 'react';

type Props = { label: string; children: ReactNode; title?: string };

/** One fact of the song header ("Tonacja Em"): a quiet label and a bold mono value (design v2 1a). */
export const SongHeroFact = ({ label, children, title }: Props) => (
  <span title={title} className="whitespace-nowrap font-mono text-[13px] text-[var(--ink-3)]">
    {label} <b className="font-medium text-[var(--ink)]">{children}</b>
  </span>
);
