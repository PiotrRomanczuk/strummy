import { cn } from '@/lib/utils';

/**
 * A check mark that draws itself once an ancestor `LandingInView` is on screen.
 * Decorative: the text beside it carries the meaning. `className` sets size and
 * colour, `delay` is a Tailwind delay class.
 */
export const LandingDrawnCheck = ({ className, delay }: { className?: string; delay?: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden className={className}>
    <path
      d="M3 8.5l3.2 3.2L13 4.8"
      pathLength={1}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        '[stroke-dasharray:1] [stroke-dashoffset:1] transition-[stroke-dashoffset] duration-500',
        'group-data-[inview=true]/inview:[stroke-dashoffset:0]',
        delay
      )}
    />
  </svg>
);
