import type { ReactNode } from 'react';

import { BILLING_CARD, BILLING_CARD_HEAD } from './family-billing.styles';

type Props = {
  title: string;
  /** Muted text on the right of the header (what the card lists). */
  aside?: string;
  testId?: string;
  children: ReactNode;
};

/** One card of the billing page: a bold title, a muted aside, then rows. */
export const FamilyBillingCard = ({ title, aside, testId, children }: Props) => (
  <section className={BILLING_CARD} data-testid={testId}>
    <div className={BILLING_CARD_HEAD}>
      <h2 className="m-0 text-sm font-semibold text-[var(--ink)]">{title}</h2>
      {aside && <span className="text-[13px] text-[var(--ink-4)]">{aside}</span>}
    </div>
    {children}
  </section>
);
