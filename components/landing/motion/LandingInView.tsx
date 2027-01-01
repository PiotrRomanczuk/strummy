'use client';

import { useRef, type ReactNode } from 'react';
import { useInView } from 'framer-motion';

import { cn } from '@/lib/utils';

/**
 * Marks its box with `data-inview="true"` the first time it scrolls into view.
 * Children style their end state with `group-data-[inview=true]/inview:` and a
 * CSS transition, so the content is always in the HTML and readable without
 * JavaScript, and the global reduced-motion rule makes every transition instant.
 */
export const LandingInView = ({
  children,
  className,
  amount = 0.4,
}: {
  children: ReactNode;
  className?: string;
  amount?: number;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, amount });

  return (
    <div ref={ref} data-inview={isInView} className={cn('group/inview', className)}>
      {children}
    </div>
  );
};
