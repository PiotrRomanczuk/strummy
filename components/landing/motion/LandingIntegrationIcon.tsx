import { cn } from '@/lib/utils';

// One line drawing per integration, in tile order: calendar, tab, sound wave, play.
const PATHS = [
  'M4 7h16v13H4zM4 11h16M8 4v4M16 4v4',
  'M4 6h16M4 10h16M4 14h16M4 18h16M9 6v12M15 6v12',
  'M4 12v0M7 9v6M10 5v14M13 8v8M16 10v4M19 7v10',
  'M3 6h18v12H3zM10 9.5l5 2.5-5 2.5z',
];
const DELAY = [
  'delay-[100ms] motion-reduce:delay-0',
  'delay-[250ms] motion-reduce:delay-0',
  'delay-[400ms] motion-reduce:delay-0',
  'delay-[550ms] motion-reduce:delay-0',
];

/** Decorative icon that draws itself once an ancestor `LandingInView` is on screen. */
export const LandingIntegrationIcon = ({ index }: { index: number }) => (
  <svg viewBox="0 0 24 24" aria-hidden className="mb-2 size-6 text-[var(--gold-2)]">
    <path
      d={PATHS[index]}
      pathLength={1}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        '[stroke-dasharray:1] [stroke-dashoffset:1] transition-[stroke-dashoffset] duration-[900ms] ease-out',
        'group-data-[inview=true]/inview:[stroke-dashoffset:0]',
        DELAY[index]
      )}
    />
  </svg>
);
