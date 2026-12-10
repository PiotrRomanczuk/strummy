'use client';

import { useState, type ReactNode } from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { useMediaQuery } from '@/hooks/useMediaQuery';

interface DebugSectionProps {
  title: string;
  /** Short suffix shown next to the title, e.g. the number of cron jobs. */
  count?: number;
  children: ReactNode;
}

const ITEM = 'section';

/**
 * Section that is always open from `md` up and collapsible on a phone
 * (design 1b). Closed by default on a phone. The body stays mounted (so a
 * closed section is still in the DOM) and Radix hides it with the `hidden`
 * attribute.
 */
export function DebugSection({ title, count, children }: DebugSectionProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [value, setValue] = useState('');

  return (
    <section>
      <h2 className="text-lg font-semibold max-md:hidden">
        {title}
        {count !== undefined && (
          <span className="ml-1.5 font-[family-name:var(--mono)] text-sm font-normal text-[var(--ink-3)]">
            ({count})
          </span>
        )}
      </h2>
      <Accordion
        type="single"
        collapsible
        value={isDesktop ? ITEM : value}
        onValueChange={setValue}
      >
        <AccordionItem value={ITEM} className="border-b-0">
          <AccordionTrigger className="min-h-11 items-center rounded-xl border border-[var(--rule)] bg-card px-4 py-0 hover:no-underline md:hidden">
            {title}
            {count !== undefined && ` (${count})`}
          </AccordionTrigger>
          <AccordionContent forceMount className="pt-3 pb-0">
            {children}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </section>
  );
}
