import { cn } from '@/lib/utils';
import {
  STATUS_TONE_CLASSES,
  getStatusEntryClasses,
  type StatusEntry,
  type StatusTone,
} from '@/lib/utils/status-dictionary';

interface StatusBadgeProps {
  status: string;
  /** Legacy: per-call class map. Unknown status falls back to the neutral tone. */
  styleMap?: Record<string, string>;
  labelMap?: Record<string, string>;
  /** v2: pick a tone directly (ignored when `entry` is given). */
  tone?: StatusTone;
  /** v2: dictionary entry (tone + outline + dot), see `getStatusEntry`. */
  entry?: StatusEntry;
  className?: string;
}

// Shape from design v2 (1e): 22px pill, 11.5px medium, leading dot.
const SHAPE =
  'inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-[9px] text-[11.5px] font-medium';
const DOT = "before:size-1.5 before:rounded-full before:bg-current before:content-['']";

export function StatusBadge({
  status,
  styleMap,
  labelMap,
  tone,
  entry,
  className,
}: StatusBadgeProps) {
  const resolved: StatusEntry | undefined = entry ?? (tone ? { tone } : undefined);
  const colors = resolved
    ? getStatusEntryClasses(resolved)
    : (styleMap?.[status] ?? STATUS_TONE_CLASSES.neutral);

  return (
    <span className={cn(SHAPE, !resolved?.noDot && DOT, colors, className)}>
      {labelMap?.[status] ?? status}
    </span>
  );
}
