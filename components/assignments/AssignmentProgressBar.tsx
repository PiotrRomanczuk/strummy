import { cn } from '@/lib/utils';

/** Thin progress bar; the width is the one runtime value, everything else is classes. */
export const AssignmentProgressBar = ({ pct, className }: { pct: number; className?: string }) => (
  <div
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={pct}
    className={cn('h-1 overflow-hidden rounded-full bg-[var(--rule)]', className)}
  >
    <div
      className={cn('h-full', pct >= 100 ? 'bg-[var(--success)]' : 'bg-[var(--gold-2)]')}
      style={{ width: `${pct}%` }}
    />
  </div>
);
