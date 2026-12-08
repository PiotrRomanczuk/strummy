import type { ReactNode } from 'react';
import Image from 'next/image';
import { Lock } from 'lucide-react';

/** Honest placeholder frame for screenshots we haven't produced yet. */
export const Placeholder = ({
  label,
  note = 'screenshot',
  height = 400,
}: {
  label: string;
  note?: string;
  height?: number;
}) => (
  <div
    style={{
      width: '100%',
      height,
      position: 'relative',
      background: `repeating-linear-gradient(135deg,
        var(--rule-2) 0px, var(--rule-2) 1px,
        transparent 1px, transparent 9px)`,
      backgroundColor: 'var(--paper)',
      border: '1px solid var(--rule)',
      borderRadius: 12,
      display: 'grid',
      placeItems: 'center',
      overflow: 'hidden',
    }}
  >
    <div
      style={{
        padding: '10px 16px',
        border: '1px solid var(--rule)',
        background: 'var(--card)',
        borderRadius: 8,
        fontFamily: 'var(--mono)',
        fontSize: 12,
        color: 'var(--ink-3)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        textAlign: 'center',
      }}
    >
      <span
        style={{
          color: 'var(--gold-2)',
          fontSize: 11,
          letterSpacing: '.1em',
          textTransform: 'uppercase',
        }}
      >
        {note}
      </span>
      <span>{label}</span>
    </div>
  </div>
);

/** Browser chrome around a product shot. */
export const BrowserFrame = ({
  children,
  url = 'strummy.online',
  height,
}: {
  children: ReactNode;
  url?: string;
  height?: number;
}) => (
  <div className="w-full overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)] shadow-xl">
    <div className="flex h-[34px] items-center gap-2.5 border-b border-[var(--rule)] bg-[var(--paper)] px-3.5">
      <div className="flex gap-1.5 opacity-85" aria-hidden>
        <span className="size-2.5 rounded-full bg-[var(--danger)]" />
        <span className="size-2.5 rounded-full bg-[var(--gold)]" />
        <span className="size-2.5 rounded-full bg-[var(--success)]" />
      </div>
      <div className="mx-auto flex h-[22px] min-w-0 max-w-[340px] flex-1 items-center gap-1.5 rounded-md border border-[var(--rule)] bg-[var(--card)] px-2.5 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
        <Lock className="size-2.5 shrink-0" aria-hidden />
        <span className="truncate">{url}</span>
      </div>
      <div className="w-11" />
    </div>
    <div className="bg-[var(--ivory)]" style={height ? { height } : undefined}>
      {children}
    </div>
  </div>
);

/** A real product screenshot (1440x900 capture) inside the browser chrome. */
export const ScreenshotShot = ({ src, alt, url }: { src: string; alt: string; url: string }) => (
  <BrowserFrame url={url}>
    {/* The captures are light-theme; dimmed in dark so they do not glare. */}
    <Image
      src={src}
      alt={alt}
      width={1440}
      height={900}
      sizes="(max-width: 900px) 100vw, 640px"
      className="block h-auto w-full dark:brightness-[.82]"
    />
  </BrowserFrame>
);
