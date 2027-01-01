import { cn } from '@/lib/utils';

/**
 * Thin progress bar; the width is the one runtime value, everything else is
 * classes. `label` is its accessible name (#3756: axe aria-progressbar-name).
 */
export const AssignmentProgressBar = ({
  pct,
  label,
  className,
}: {
  pct: number;
  label: string;
  className?: string;
}) => (
  <div
    role="progressbar"
    aria-label={label}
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
