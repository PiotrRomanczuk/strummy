'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

type Props = {
  numeral: string;
  title: string;
  /** Rows start open; the optional extras can start folded. */
  defaultOpen?: boolean;
  isCollapsible?: boolean;
  /** A field inside has an error: the section unfolds and stays open until it is fixed. */
  hasError?: boolean;
  children: ReactNode;
};

/**
 * One row of the design v2 assignment form: a label column (numeral + title) and
 * the fields beside it. Folded content stays mounted, so typed values survive.
 */
export const AssignmentCreateSection = ({
  numeral,
  title,
  defaultOpen = true,
  isCollapsible = false,
  hasError = false,
  children,
}: Props) => {
  const t = useTranslations('Assignments');
  const [isOpen, setIsOpen] = useState(defaultOpen);
  if (hasError && !isOpen) setIsOpen(true);
  const bodyId = `section-${numeral.replace(/\W+/g, '').toLowerCase()}`;

  return (
    <section className="grid gap-3 border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0 md:grid-cols-[180px_1fr] md:gap-6">
      <div>
        <div className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
          {numeral}
        </div>
        <h2 className="mt-1 font-serif text-lg leading-tight font-medium">{title}</h2>
        {isCollapsible && (
          <Button
            type="button"
            variant="link"
            size="sm"
            aria-expanded={isOpen}
            aria-controls={bodyId}
            aria-label={`${isOpen ? t('createFormCollapse') : t('createFormExpand')}: ${title}`}
            onClick={() => setIsOpen((v) => !v)}
            className="mt-2"
          >
            {isOpen ? t('createFormCollapse') : t('createFormExpand')}
          </Button>
        )}
      </div>
      <div id={bodyId} hidden={!isOpen} className="min-w-0">
        {children}
      </div>
    </section>
  );
};
