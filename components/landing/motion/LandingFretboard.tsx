import { cn } from '@/lib/utils';

const STRINGS = [0, 1, 2, 3, 4, 5] as const;
const STRING_DELAY = [
  '[animation-delay:0ms]', '[animation-delay:60ms]', '[animation-delay:120ms]',
  '[animation-delay:180ms]', '[animation-delay:240ms]', '[animation-delay:300ms]',
]; // prettier-ignore

// Inlay dots at frets 3, 5, 7, 9 and 12, as a share of the strip's width.
const DOTS = [
  { left: 'left-[10%]', delay: '[animation-delay:0ms]' },
  { left: 'left-[18%]', delay: '[animation-delay:250ms]' },
  { left: 'left-[26%]', delay: '[animation-delay:500ms]' },
  { left: 'left-[34%]', delay: '[animation-delay:750ms]' },
  { left: 'left-[47%]', delay: '[animation-delay:1000ms]' },
];

/**
 * Decorative fretboard strip. The inlay dots light up in a slow wave; the
 * strings shiver while the pointer is over an ancestor marked `group/strings`.
 * Both are CSS animations, so the global reduced-motion rule stops them.
 */
export const LandingFretboard = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('relative h-[72px] overflow-hidden', className)}>
    <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,var(--rule-2)_0_1px,transparent_1px_4.1667%)]" />
    <div className="absolute inset-0 flex flex-col justify-between py-1.5">
      {STRINGS.map((s) => (
        <span
          key={s}
          className={cn(
            'block h-px bg-[var(--ink-4)] opacity-50 group-hover/strings:animate-[landing-string_.45s_ease-in-out_3]',
            STRING_DELAY[s]
          )}
        />
      ))}
    </div>
    {DOTS.map((dot) => (
      <span
        key={dot.left}
        className={cn(
          'absolute top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-[var(--gold)] opacity-30',
          'animate-[landing-dot_3.5s_ease-in-out_infinite]',
          dot.left,
          dot.delay
        )}
      />
    ))}
  </div>
);
