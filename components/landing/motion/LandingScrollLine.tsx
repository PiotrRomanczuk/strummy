'use client';

import { useRef } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';

import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';

/**
 * Decorative gold line that draws itself from left to right as its row scrolls
 * through the viewport. With reduced motion it is simply drawn.
 */
export const LandingScrollLine = ({ className }: { className?: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const isReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.9', 'start 0.45'] });
  const drawn = useSpring(useTransform(scrollYProgress, [0, 1], [0, 1]), {
    stiffness: 120,
    damping: 24,
  });

  return (
    <div ref={ref} aria-hidden className={cn('pointer-events-none', className)}>
      <motion.div
        className="h-px origin-left bg-[var(--gold)]"
        // Runtime value: the line's length follows the scroll position.
        style={{ scaleX: isReduced ? 1 : drawn }}
      />
    </div>
  );
};
