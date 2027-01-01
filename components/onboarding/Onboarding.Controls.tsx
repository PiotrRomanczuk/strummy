/**
 * Selectable controls shared by the onboarding steps (design v2 1a): toggle
 * chip, number tile (practice target / lesson length) and a level card.
 * Selection is announced with `aria-pressed`; colours come from the
 * `.theme-strummy` tokens, so the dark theme follows without extra classes.
 */
import { cn } from '@/lib/utils';

const FOCUS =
  'outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-[var(--gold-tint)] focus-visible:border-[var(--gold)]';

const TILE_BASE = `rounded-xl border bg-[var(--card)] text-left ${FOCUS} hover:border-[var(--gold)] active:scale-[0.99]`;
const TILE_ON = 'border-[var(--gold)] bg-[var(--gold-tint)] shadow-[inset_0_0_0_1px_var(--gold)]';

export const Chip = ({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(
      'inline-flex min-h-[34px] items-center rounded-full border px-3.5 text-[12.5px] font-medium max-md:min-h-11',
      FOCUS,
      active
        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
        : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
    )}
  >
    {label}
  </button>
);

export const SegmentTile = ({
  value,
  unit,
  active,
  onClick,
}: {
  value: number;
  unit: string;
  active: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(TILE_BASE, 'px-1 py-2.5 text-center', active && TILE_ON)}
  >
    <span className="block font-[family-name:var(--mono)] text-[18px] font-medium leading-none text-[var(--ink)]">
      {value}
    </span>
    <span className="mt-1 block font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.12em] text-[var(--ink-4)]">
      {unit}
    </span>
  </button>
);

export const LevelCard = ({
  title,
  sub,
  active,
  onClick,
}: {
  title: string;
  sub: string;
  active: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(TILE_BASE, 'relative px-4 py-3.5', active && TILE_ON)}
  >
    <span className="mb-[3px] block pr-5 text-[14.5px] font-medium text-[var(--ink)]">{title}</span>
    <span className="block text-[13px] leading-[1.45] text-[var(--ink-3)]">{sub}</span>
    {active && (
      <span
        aria-hidden="true"
        className="absolute right-2.5 top-2.5 grid size-4 place-items-center rounded-full bg-[var(--gold)] text-[11px] font-semibold text-[var(--on-accent)]"
      >
        ✓
      </span>
    )}
  </button>
);
