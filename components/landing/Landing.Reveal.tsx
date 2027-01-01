'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { armBelowFold } from './motion/landing-reveal.helpers';

type Props = { children: ReactNode; delay?: number };

const REVEAL =
  'motion-safe:data-[reveal=pending]:translate-y-6 motion-safe:data-[reveal=pending]:opacity-0 ' +
  'data-[reveal=shown]:transition-[opacity,translate] data-[reveal=shown]:duration-[600ms] ' +
  'data-[reveal=shown]:ease-out data-[reveal=shown]:[transition-delay:var(--reveal-delay,0s)]';

/**
 * Fades + slides a section in when it scrolls into view. The server sends it
 * visible, so it reads without JavaScript and before hydration; only a section
 * still below the screen after hydration is hidden, then revealed on scroll.
 */
export const LandingReveal = ({ children, delay = 0 }: Props) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return armBelowFold(el, {
      onArm: () => (el.dataset.reveal = 'pending'),
      onEnter: () => (el.dataset.reveal = 'shown'),
    });
  }, []);

  return (
    <div
      ref={ref}
      className={REVEAL}
      style={delay ? ({ '--reveal-delay': `${delay}s` } as CSSProperties) : undefined}
    >
      {children}
    </div>
  );
};

/**
 * Entrance for what is on screen at load (the hero): a CSS animation from the
 * first paint, so it needs no JavaScript and never waits for hydration.
 * `fade={false}` only slides: for the column that holds the page's largest text,
 * which must be painted in the first frame.
 */
export const LandingEnter = ({ children, delay = 0, fade = true }: Props & { fade?: boolean }) => (
  <div
    className={cn(
      'motion-safe:animate-[landing-enter_0.6s_ease-out_backwards]',
      !fade && '[--landing-enter-from:1]'
    )}
    style={delay ? { animationDelay: `${delay}s` } : undefined}
  >
    {children}
  </div>
);

/**
 * Subtle lift + scale on hover, for feature shots and cards. Plain CSS: the
 * markup is the same on the server and the client whatever the visitor's
 * motion setting, so it cannot mismatch on hydration.
 */
export const LandingHoverLift = ({ children }: { children: ReactNode }) => (
  <div
    className={cn(
      'transition-[translate,scale] duration-300 ease-[cubic-bezier(0.3,1.4,0.6,1)]',
      'motion-safe:hover:-translate-y-1 motion-safe:hover:scale-[1.02] motion-safe:active:scale-[0.98]'
    )}
  >
    {children}
  </div>
);
