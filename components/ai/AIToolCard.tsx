import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface AIToolCardProps {
  title: string;
  description?: string;
  /** Right side of the title row (e.g. "Zaktualizowano 18:24"). */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Card of one AI tool: serif title, one-line description, then the tool itself. */
export function AIToolCard({ title, description, aside, children, className }: AIToolCardProps) {
  return (
    <section
      className={cn(
        'space-y-4 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-4 md:p-5',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-[18px] font-normal text-[var(--ink)]">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-[var(--ink-3)]">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
