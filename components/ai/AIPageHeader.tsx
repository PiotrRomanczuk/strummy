import type { ReactNode } from 'react';
import { AITabs } from '@/components/ai/AITabs';

interface AIPageHeaderProps {
  title: string;
  subtitle?: ReactNode;
}

/** Title, one-line subtitle and the shared AI tabs: the head of every AI screen. */
export function AIPageHeader({ title, subtitle }: AIPageHeaderProps) {
  return (
    <header className="space-y-1.5">
      <h1 className="font-serif text-[28px] font-normal leading-tight tracking-[-0.02em] text-[var(--ink)] md:text-[32px]">
        {title}
      </h1>
      {subtitle && <p className="text-[13.5px] text-[var(--ink-3)]">{subtitle}</p>}
      <AITabs className="mt-4" />
    </header>
  );
}
