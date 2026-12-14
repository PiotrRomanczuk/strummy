'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

type Props = {
  /** Section title, e.g. "Tożsamość". */
  title: string;
  /** How many of the section's fields are filled in. */
  populated: number;
  /** How many fields the section currently shows. */
  total: number;
  children: ReactNode;
  /** data-testid for tests and the manual report. */
  testId?: string;
};

/**
 * Section card of the student forms (design v2 `u-sec`): serif title on the
 * left, a "N z M" fill counter on the right, the section's fields below.
 * Shared by the create form and — as the same cards — the edit form.
 */
export const StudentFormCard = ({ title, populated, total, children, testId }: Props) => {
  const t = useTranslations('Users');

  return (
    <section
      data-testid={testId}
      className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-4 md:px-[22px] md:py-5"
    >
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="m-0 font-[family-name:var(--serif)] text-lg font-medium tracking-[-0.01em] text-[var(--ink)]">
          {title}
        </h2>
        <span className="shrink-0 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
          {t('formCardCount', { populated, total })}
        </span>
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
};
