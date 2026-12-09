import type { CSSProperties } from 'react';

/**
 * Claude Design `btnGhost`, as a style object.
 * Kept for the cards that still use inline styles (delete button, assignments);
 * new code uses `lessonGhostButtonClass`.
 */
export const lessonGhostButton: CSSProperties = {
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid var(--rule)',
  background: 'var(--card)',
  color: 'var(--ink-2)',
  fontSize: 12,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  textDecoration: 'none',
  fontFamily: 'var(--sans)',
};

/** Claude Design `btnGhost` on tokens. */
export const lessonGhostButtonClass =
  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--ink-2)] no-underline hover:bg-[var(--rule-2)] disabled:cursor-wait disabled:opacity-60';

export const lessonSerif = 'font-[family-name:var(--serif)]';
export const lessonMono = 'font-[family-name:var(--mono)]';

/** Small uppercase mono label (eyebrows, "notes & history" toggle). */
export const lessonMonoLabelClass = `${lessonMono} text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]`;

/** Textarea of the lesson-notes and song-notes editors. */
export const lessonTextareaClass =
  'w-full resize-y rounded-lg border border-[var(--rule)] bg-[var(--paper)] text-[var(--ink-2)] text-[13px] leading-[1.55] font-[family-name:var(--sans)] placeholder:text-[var(--ink-4)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]';
