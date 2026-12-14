import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Design v2 `card`: 12px radius, hairline border, clipped rows. */
export const OvCard = ({
  children,
  className,
  testId,
}: {
  children: ReactNode;
  className?: string;
  testId?: string;
}) => (
  <section
    data-testid={testId}
    className={cn(
      'overflow-hidden rounded-xl border border-[var(--rule)] bg-[var(--card)]',
      className
    )}
  >
    {children}
  </section>
);

/** Design v2 `chd`: serif title with an optional muted line under it. */
export const OvCardHead = ({ title, sub }: { title: ReactNode; sub?: ReactNode }) => (
  <div className="border-b border-[var(--rule)] px-[18px] py-3.5">
    <h3 className="font-[family-name:var(--serif)] text-lg font-medium leading-snug text-[var(--ink)]">
      {title}
    </h3>
    {sub && <p className="text-[13px] text-[var(--ink-3)]">{sub}</p>}
  </div>
);

/** Design v2 `k-row`: one hairline-separated row inside a card. */
export const OvRow = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div
    className={cn(
      'flex items-center gap-3 border-t border-[var(--rule-2)] px-[18px] py-3 text-[13.5px] text-[var(--ink)] first:border-t-0',
      className
    )}
  >
    {children}
  </div>
);

/** A quiet text link-button, as the design's `lnk`. */
export const OV_LINK =
  'cursor-pointer rounded text-[13px] font-medium text-[var(--gold-2)] hover:underline disabled:cursor-not-allowed disabled:opacity-50 max-md:inline-flex max-md:min-h-11 max-md:items-center';

/** Same, in the danger tone (design `lnk dgr`). */
export const OV_LINK_DANGER = OV_LINK.replace('text-[var(--gold-2)]', 'text-[var(--danger)]');
