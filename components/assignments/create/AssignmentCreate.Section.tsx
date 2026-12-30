'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type Props = {
  title: string;
  defaultOpen?: boolean;
  /** A field inside has an error: the section unfolds and stays open until it is fixed. */
  hasError?: boolean;
  children: ReactNode;
};

const BODY_ID = 'assignment-more';

/** The folded part of the form. Its content stays mounted, so typed values survive. */
export const AssignmentCreateSection = ({
  title,
  defaultOpen = false,
  hasError = false,
  children,
}: Props) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  if (hasError && !isOpen) setIsOpen(true);

  return (
    <section className="border-t border-border pt-2">
      <Button
        type="button"
        variant="ghost"
        aria-expanded={isOpen}
        aria-controls={BODY_ID}
        onClick={() => setIsOpen((v) => !v)}
        className="-mx-3 h-12 w-[calc(100%+1.5rem)] justify-between px-3 text-foreground"
      >
        {title}
        <ChevronDown
          className={cn('transition-transform', isOpen && 'rotate-180')}
          aria-hidden="true"
        />
      </Button>
      <div id={BODY_ID} hidden={!isOpen} className="pt-3">
        {children}
      </div>
    </section>
  );
};
