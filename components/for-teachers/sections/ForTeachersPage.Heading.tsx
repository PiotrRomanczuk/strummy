import type { ReactNode } from 'react';

import { EYEBROW, H2 } from './for-teachers-page.styles';

/** The italic gold words inside a heading (`<em>` in the messages). */
export const goldWords = (chunks: ReactNode) => (
  <em className="text-[var(--gold-ink)] italic">{chunks}</em>
);

export const SectionHeading = ({ eyebrow, children }: { eyebrow: string; children: ReactNode }) => (
  <>
    <p className={EYEBROW}>{eyebrow}</p>
    <h2 className={H2}>{children}</h2>
  </>
);
