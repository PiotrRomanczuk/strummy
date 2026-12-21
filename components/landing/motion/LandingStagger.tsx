'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

import { listItem, safeVariants, staggerContainer } from '@/lib/animations/variants';

type Props = { children: ReactNode; className?: string };

/** Container whose `LandingStaggerItem` children enter one after another when it scrolls into view. */
export const LandingStagger = ({ children, className }: Props) => (
  <motion.div
    className={className}
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 0.3 }}
    variants={safeVariants(staggerContainer)}
  >
    {children}
  </motion.div>
);

export const LandingStaggerItem = ({ children, className }: Props) => (
  <motion.div className={className} variants={safeVariants(listItem)}>
    {children}
  </motion.div>
);
