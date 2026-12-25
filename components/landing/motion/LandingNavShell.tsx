'use client';

import { useState, type ReactNode } from 'react';
import { motion, useMotionValueEvent, useScroll } from 'framer-motion';

import { useReducedMotion } from '@/hooks/useReducedMotion';

const SCROLLED_AFTER = 24;

/**
 * The sticky landing header. Once the page is scrolled it marks itself
 * `data-scrolled` (children shrink with `group-data-[scrolled=true]/nav:`)
 * and a thin gold line along its bottom edge shows how far down the page is.
 */
export const LandingNavShell = ({ children }: { children: ReactNode }) => {
  const { scrollY, scrollYProgress } = useScroll();
  const [isScrolled, setIsScrolled] = useState(false);
  const isReduced = useReducedMotion();

  useMotionValueEvent(scrollY, 'change', (y) => setIsScrolled(y > SCROLLED_AFTER));

  return (
    <header
      data-testid="landing-nav"
      data-scrolled={isScrolled}
      className="group/nav sticky top-0 z-20 border-b border-[var(--rule)] bg-[var(--ivory)]/90 backdrop-blur-md"
    >
      {children}
      {isReduced ? null : (
        <motion.div
          aria-hidden
          className="absolute inset-x-0 -bottom-px h-px origin-left bg-[var(--gold)]"
          // Runtime value: the line's length follows the scroll position.
          style={{ scaleX: scrollYProgress }}
        />
      )}
    </header>
  );
};
