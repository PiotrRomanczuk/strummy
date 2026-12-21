'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import { useLocale } from 'next-intl';

import { getReducedMotion } from '@/hooks/useReducedMotion';
import { armBelowFold } from './landing-reveal.helpers';

const DURATION = 1.4;

/**
 * A number that counts up from zero when it scrolls into view. The server
 * renders the final value, so it is correct without JavaScript, for crawlers
 * and with reduced motion. A number already on screen at hydration stays as it
 * is: resetting a value the visitor has read to zero would be a flicker.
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
  const providerLocale = useLocale();
  const locale = localeProp ?? providerLocale;
  const [shown, setShown] = useState(value);
  const formatter = useMemo(
    () => new Intl.NumberFormat(locale, { useGrouping: 'always' }),
    [locale]
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || getReducedMotion()) return;
    let controls: ReturnType<typeof animate> | undefined;
    const disarm = armBelowFold(el, {
      onArm: () => setShown(0),
      onEnter: () => {
        controls = animate(0, value, {
          duration: DURATION,
          ease: 'easeOut',
          onUpdate: (latest) => setShown(Math.round(latest)),
        });
      },
    });
    return () => {
      disarm?.();
      controls?.stop();
    };
  }, [value]);

  return (
    <span ref={ref} className="tabular-nums">
      {formatter.format(shown)}
      {suffix}
    </span>
  );
};
