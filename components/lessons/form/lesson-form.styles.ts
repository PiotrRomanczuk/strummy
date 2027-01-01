/**
 * Tailwind class strings shared by the lesson form's fields. Colours come from
 * the `.theme-strummy` tokens, so dark mode needs no extra variants.
 */
export const FIELD = 'flex flex-col gap-1.5';

export const LABEL =
  'font-[family-name:var(--sans)] text-[11px] font-medium uppercase tracking-[.12em] text-[var(--ink-3)]';

export const REQUIRED = 'ml-1 text-[var(--gold-2)]';

export const HINT = 'text-[11px] italic text-[var(--ink-4)]';

export const INPUT =
  'block w-full rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 py-[9px] text-[13px] text-[var(--ink)] outline-none focus-visible:border-[var(--gold-2)] focus-visible:ring-2 focus-visible:ring-[var(--gold-tint)] disabled:opacity-60 max-md:min-h-11 max-md:text-base';

/** Mockup "filled" state: a field holding a value turns gold-tinted. */
export const INPUT_FILLED = 'border-[var(--gold-dim)] bg-[var(--gold-tint)]';

export const TEXTAREA = `${INPUT} min-h-[100px] resize-y leading-normal`;
