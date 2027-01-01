import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type Props = { title: string; aside?: string; className?: string; children: ReactNode };

export const AccountCard = ({ title, aside, className, children }: Props) => (
  <section
    className={cn(
      'flex min-w-0 flex-col gap-3.5 rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-4 text-sm md:p-5',
      className
    )}
  >
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="m-0 font-serif text-xl font-normal">{title}</h2>
      {aside && <span className="text-[13px] text-[var(--ink-3)]">{aside}</span>}
    </div>
    {children}
  </section>
);
