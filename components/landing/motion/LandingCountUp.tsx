'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, useInView } from 'framer-motion';
import { useLocale } from 'next-intl';

import { useReducedMotion } from '@/hooks/useReducedMotion';

const DURATION = 1.4;

/**
 * A number that counts up from zero the first time it scrolls into view.
 * The server renders the final value, so it is correct without JavaScript,
 * for crawlers and with reduced motion.
 */
export const LandingCountUp = ({
  value,
  suffix = '',
  locale: localeProp,
}: {
  value: number;
  suffix?: string;
  /** Overrides the provider's locale, for a server parent that already knows it. */
  locale?: string;
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.6 });
  const isReduced = useReducedMotion();
  const providerLocale = useLocale();
  const locale = localeProp ?? providerLocale;
  const [shown, setShown] = useState(value);
  const formatter = useMemo(
    () => new Intl.NumberFormat(locale, { useGrouping: 'always' }),
    [locale]
  );

  useEffect(() => {
    if (!isInView || isReduced) return;
    const controls = animate(0, value, {
      duration: DURATION,
      ease: 'easeOut',
      onUpdate: (latest) => setShown(Math.round(latest)),
    });
    return () => controls.stop();
  }, [isInView, isReduced, value]);

  return (
    <span ref={ref} className="tabular-nums">
      {formatter.format(shown)}
      {suffix}
    </span>
  );
};
