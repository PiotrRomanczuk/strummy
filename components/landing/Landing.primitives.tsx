import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { PickMark } from '@/components/shared/BrandMark';
import { cn } from '@/lib/utils';
import { HEALTH_COLOR, type SampleStudent } from './landing.data';

export const LandingContainer = ({ children }: { children: ReactNode }) => (
  <div className="ui-land-container">{children}</div>
);

export const SectionKicker = ({
  children,
  align = 'left',
}: {
  children: ReactNode;
  align?: 'left' | 'center';
}) => (
  <div
    className={cn(
      'mb-3.5 flex items-center gap-2.5 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.22em] text-[var(--gold-2)]',
      align === 'center' && 'justify-center'
    )}
  >
    <span className="h-px w-[18px] bg-[var(--gold)]" />
    <span>{children}</span>
    <span className="h-px w-[18px] bg-[var(--gold)]" />
  </div>
);

/** Display serif heading. `sizeClass` maps to the clamp() classes in design-tokens.css. */
export const Display = ({
  children,
  sizeClass = 'text-[clamp(30px,3.8vw,48px)]',
  align = 'left',
  className,
  style,
}: {
  children: ReactNode;
  sizeClass?: string;
  align?: 'left' | 'center';
  className?: string;
  style?: CSSProperties;
}) => (
  <h2
    className={cn(
      // Size first: tailwind-merge would let a later font size drop the leading.
      sizeClass,
      'm-0 text-balance font-[family-name:var(--serif)] font-normal leading-[1.02] tracking-[-0.028em] text-[var(--ink)]',
      align === 'center' && 'text-center',
      className
    )}
    style={style}
  >
    {children}
  </h2>
);

export const Eyebrow = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div
    style={{
      fontFamily: 'var(--mono)',
      fontSize: 11,
      letterSpacing: '.22em',
      textTransform: 'uppercase',
      color: 'var(--ink-4)',
      ...style,
    }}
  >
    {children}
  </div>
);

/** CTA link styled as the landing's pill button (variants live in design-tokens.css). */
export const CtaLink = ({
  href,
  children,
  variant = 'primary',
  size = 'md',
  style,
}: {
  href: string;
  children: ReactNode;
  variant?: 'primary' | 'ghost';
  size?: 'md' | 'lg';
  style?: CSSProperties;
}) => {
  const className = `ui-land-btn ui-land-btn--${variant}${size === 'lg' ? ' is-lg' : ''}`;
  const isInternal = href.startsWith('/');
  if (isInternal) {
    return (
      <Link href={href} className={className} style={style}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={href}
      className={className}
      style={style}
      {...(href.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
    >
      {children}
    </a>
  );
};

export const ArrowRight = ({ size = 14 }: { size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
  >
    <path d="M5 12h14M13 5l7 7-7 7" />
  </svg>
);

export const PlayGlyph = ({ size = 12 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <polygon points="6,4 20,12 6,20" />
  </svg>
);

export const Wordmark = ({
  fontSize = 22,
  textClassName,
}: {
  fontSize?: number;
  /** For a bar that has no room for the name: keep it for screen readers only. */
  textClassName?: string;
}) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: fontSize * 0.22 }}>
    <PickMark size={Math.round(fontSize * 0.9)} />
    <span
      className={textClassName}
      style={{
        fontFamily: 'var(--serif)',
        fontWeight: 500,
        fontSize,
        letterSpacing: '-0.02em',
        color: 'var(--ink)',
      }}
    >
      Strummy
    </span>
  </span>
);

export const SampleAvatar = ({ s, size = 32 }: { s: SampleStudent; size?: number }) => (
  <span
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: s.color,
      color: '#fff',
      display: 'inline-grid',
      placeItems: 'center',
      fontSize: size * 0.38,
      fontWeight: 600,
      flex: '0 0 auto',
      fontFamily: 'var(--sans)',
    }}
  >
    {s.avatar}
  </span>
);

export const HealthDot = ({
  health,
  size = 8,
}: {
  health: SampleStudent['health'];
  size?: number;
}) => (
  <span
    style={{
      display: 'inline-block',
      width: size,
      height: size,
      borderRadius: '50%',
      background: HEALTH_COLOR[health],
    }}
  />
);
