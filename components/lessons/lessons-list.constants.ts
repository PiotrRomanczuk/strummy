/**
 * Class maps for the lessons list. Written out in full so Tailwind's scanner
 * sees every class name; the colours are theme tokens, so dark mode follows.
 */

/** One progress dot per song on a lesson row (design v2, `.l-dots`). */
export const SONG_DOT_CLASS: Record<string, string> = {
  to_learn: 'bg-[var(--ink-4)]',
  started: 'bg-[var(--info)]',
  remembered: 'bg-[var(--gold)]',
  slow_tempo: 'bg-[var(--gold)]',
  with_author: 'bg-[var(--stage-author)]',
  mastered: 'bg-[var(--success)]',
};

export const FALLBACK_DOT_CLASS = 'bg-[var(--ink-4)]';

/** Stage label colour in the detail panel (design v2, panel `.l-song`). */
export const SONG_STAGE_TEXT_CLASS: Record<string, string> = {
  to_learn: 'text-[var(--ink-4)]',
  started: 'text-[var(--info)]',
  remembered: 'text-[var(--gold-ink)]',
  slow_tempo: 'text-[var(--gold-ink)]',
  with_author: 'text-[var(--stage-author)]',
  mastered: 'text-[var(--success)]',
};

/** Most dots a row shows. */
export const MAX_SONG_DOTS = 4;
