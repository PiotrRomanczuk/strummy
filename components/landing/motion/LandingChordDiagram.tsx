'use client';

import { motion } from 'framer-motion';

import { useReducedMotion } from '@/hooks/useReducedMotion';

const STRINGS = [6, 12, 18, 24, 30, 36];
const FRETS = [10, 20, 30, 40];
/** Open G: fingers on the low E (3rd fret), A (2nd fret) and high E (3rd fret). */
const FINGERS = [
  { cx: 12, cy: 25 },
  { cx: 6, cy: 35 },
  { cx: 36, cy: 35 },
];

const FINGER_STEP = 0.18;

/**
 * Small chord box whose fingers land one by one. Decorative: the chord name is its label.
 * Reduced motion is applied through `transition`, not `initial`: during hydration the flag
 * still has its server value, and framer-motion reads `initial` only on mount.
 */
export const LandingChordDiagram = ({ name }: { name: string }) => {
  const isReduced = useReducedMotion();

  return (
    <svg
      viewBox="0 0 42 46"
      role="img"
      aria-label={name}
      className="h-[52px] w-11 rounded-lg border border-[var(--rule)] text-[var(--ink-4)]"
    >
      <line x1="6" x2="36" y1="10" y2="10" stroke="currentColor" strokeWidth="2" />
      {FRETS.slice(1).map((y) => (
        <line key={y} x1="6" x2="36" y1={y} y2={y} stroke="currentColor" strokeWidth="0.6" />
      ))}
      {STRINGS.map((x) => (
        <line key={x} x1={x} x2={x} y1="10" y2="40" stroke="currentColor" strokeWidth="0.6" />
      ))}
      {FINGERS.map((finger, i) => (
        <motion.circle
          key={finger.cx}
          {...finger}
          r="2.6"
          className="fill-[var(--gold)]"
          initial={{ scale: 0, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={
            isReduced
              ? { duration: 0 }
              : { type: 'spring', stiffness: 420, damping: 18, delay: 0.6 + i * FINGER_STEP }
          }
        />
      ))}
    </svg>
  );
};
