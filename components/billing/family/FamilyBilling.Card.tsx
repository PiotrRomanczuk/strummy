import type { ReactNode } from 'react';

import { BILLING_CARD, BILLING_CARD_HEAD } from './family-billing.styles';

type Props = {
  title: string;
  /** Muted text on the right of the header (what the card lists). */
  aside?: string;
  testId?: string;
  /** The body brings its own card (a `DataList`): no frame of this section's own. */
  isFlush?: boolean;
  children: ReactNode;
};

/** One card of the billing page: a bold title, a muted aside, then rows. */
export const FamilyBillingCard = ({ title, aside, testId, isFlush = false, children }: Props) => (
  <section className={isFlush ? 'min-w-0' : BILLING_CARD} data-testid={testId}>
    <div className={isFlush ? 'flex items-center justify-between gap-3 pb-2.5' : BILLING_CARD_HEAD}>
      <h2 className="m-0 text-sm font-semibold text-[var(--ink)]">{title}</h2>
      {aside && <span className="text-[13px] text-[var(--ink-4)]">{aside}</span>}
    </div>
    {children}
  </section>
);
