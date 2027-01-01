import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function PanelCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-xl border border-[var(--rule)] bg-card p-4', className)}>
      {children}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="font-[family-name:var(--mono)] text-[11px] font-medium uppercase tracking-[0.13em] text-[var(--ink-4)]">
      {children}
    </p>
  );
}

export function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="font-[family-name:var(--mono)] text-lg">{value}</p>
      <p className="text-xs text-[var(--ink-3)]">{label}</p>
    </div>
  );
}
