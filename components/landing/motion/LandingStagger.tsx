import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

const STEP = 0.1;
const START = 0.3;

/**
 * A row that enters after the ones before it, as a CSS animation from the
 * first paint: the row is in the HTML and shows without JavaScript.
 */
export const LandingStaggerItem = ({
  children,
  className,
  index,
}: {
  children: ReactNode;
  className?: string;
  index: number;
}) => (
  <div
    className={cn(
      'motion-safe:animate-[landing-enter_0.3s_ease-out_backwards] [--landing-enter-y:12px]',
      className
    )}
    style={{ animationDelay: `${START + index * STEP}s` }}
  >
    {children}
  </div>
);
