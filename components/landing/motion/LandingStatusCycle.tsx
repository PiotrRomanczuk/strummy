'use client';

import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const STEP_MS = 1500;

/**
 * A row of status pills whose highlight walks along the path while the row is
 * on screen. The server renders `initial` highlighted; with reduced motion it
 * stays there.
 */
export const LandingStatusCycle = ({
  labels,
  initial = 0,
}: {
  labels: string[];
  initial?: number;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { amount: 0.6 });
  const isReduced = useReducedMotion();
  const [active, setActive] = useState(initial);

  useEffect(() => {
    if (!isInView || isReduced) return;
    const id = window.setInterval(() => setActive((i) => (i + 1) % labels.length), STEP_MS);
    return () => window.clearInterval(id);
  }, [isInView, isReduced, labels.length]);

  return (
    <div ref={ref} className="mt-4 flex flex-wrap gap-1">
      {labels.map((label, i) => (
        <StatusBadge
          key={label}
          status={label}
          entry={{ tone: i === active ? 'gold' : 'neutral', noDot: true }}
          className="transition-colors duration-500"
        />
      ))}
    </div>
  );
};
