'use client';

import { useRef, type ReactNode } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

import { useReducedMotion } from '@/hooks/useReducedMotion';

/**
 * Drifts its child a few pixels against the scroll while it crosses the
 * viewport. Nothing is clipped or scaled. With reduced motion it sits still.
 */
export const LandingParallax = ({
  children,
  range = 14,
}: {
  children: ReactNode;
  range?: number;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const isReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [range, -range]);

  return (
    <div ref={ref}>
      {/* Runtime value: the offset follows the scroll position. */}
      <motion.div style={{ y: isReduced ? 0 : y }}>{children}</motion.div>
    </div>
  );
};
