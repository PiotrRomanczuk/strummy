/**
 * Stage badge palette of the student dashboard (design v2): tokens only. Kept
 * local on purpose — the songs area owns `SongPrimitives.STAGE_COLOR`, which
 * still carries a hard-coded purple for "with author".
 */
const STAGE_BADGE: Record<string, string> = {
  to_learn: 'bg-[var(--rule-2)] text-[var(--ink-3)]',
  started: 'bg-[color-mix(in_oklab,var(--info)_14%,transparent)] text-[var(--info)]',
  remembered: 'bg-[var(--gold-tint)] text-[var(--gold-2)]',
  with_author: 'border border-[var(--gold-dim)] text-[var(--gold-2)]',
  mastered: 'bg-[color-mix(in_oklab,var(--success)_14%,transparent)] text-[var(--success)]',
};

/** Tailwind classes for a stage pill; unknown stages read as "to learn". */
export const stageBadgeClass = (status: string): string =>
  STAGE_BADGE[status] ?? STAGE_BADGE.to_learn;
