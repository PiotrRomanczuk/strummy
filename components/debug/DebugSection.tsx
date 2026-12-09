'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DebugSectionProps {
  title: string;
  /** Short suffix shown next to the title, e.g. the number of cron jobs. */
  count?: number;
  children: ReactNode;
}

/**
 * Section that is always open from `md` up and collapsible on a phone
 * (design 1b). Closed by default on a phone; the body is hidden by CSS only,
 * so the desktop layout never depends on JavaScript state.
 */
export function DebugSection({ title, count, children }: DebugSectionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const bodyId = useId();

  return (
    <section className="space-y-3">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={bodyId}
        onClick={() => setIsOpen((v) => !v)}
        className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[var(--rule)] bg-card px-4 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--gold)] md:hidden"
      >
        <span>
          {title}
          {count !== undefined && ` (${count})`}
        </span>
        <ChevronDown
          className={cn('size-4 text-[var(--ink-3)] transition-transform', isOpen && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      <h2 className="text-lg font-semibold max-md:hidden">
        {title}
        {count !== undefined && (
          <span className="ml-1.5 font-[family-name:var(--mono)] text-sm font-normal text-[var(--ink-3)]">
            ({count})
          </span>
        )}
      </h2>
      <div id={bodyId} className={cn(!isOpen && 'max-md:hidden')}>
        {children}
      </div>
    </section>
  );
}
