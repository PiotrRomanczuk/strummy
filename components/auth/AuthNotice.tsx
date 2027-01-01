'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AuthNoticeProps {
  /** `neutral` = nothing went wrong or right yet (gold mark, e.g. "@" on /unsubscribe). */
  tone: 'error' | 'success' | 'neutral';
  title: string;
  message: string;
  /** Mark shown in the circle instead of the tone's default (! or ✓). */
  glyph?: string;
}

const TONE_CLASS = {
  error:
    'border-[var(--danger)]/30 bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]',
  success:
    'border-[var(--success)]/30 bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]',
  neutral: 'border-[var(--gold-dim)] bg-[var(--gold-tint)] font-serif text-[var(--gold-2)]',
} as const;

/** Centred result block of an account screen: round glyph, serif title, one sentence. */
export function AuthNotice({ tone, title, message, glyph }: AuthNoticeProps) {
  const isError = tone === 'error';
  return (
    <div
      className="flex flex-col items-center gap-3 text-center"
      role={isError ? 'alert' : 'status'}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid h-[60px] w-[60px] place-items-center rounded-full border text-2xl font-semibold',
          TONE_CLASS[tone]
        )}
      >
        {glyph ?? (isError ? '!' : <Check className="h-7 w-7" strokeWidth={2.5} />)}
      </span>
      <h1 className="m-0 font-[family-name:var(--serif)] text-[26px] font-normal leading-[1.12] tracking-[-0.02em] sm:text-[30px]">
        {title}
      </h1>
      <p className="m-0 text-[13.5px] leading-[1.55] text-[var(--ink-3)]">{message}</p>
    </div>
  );
}
