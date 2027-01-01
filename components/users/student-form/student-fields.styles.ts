/**
 * Tailwind class strings shared by the student form sections (create + edit).
 * Same look as the old inline `inputStyle` set, on project tokens; on phones
 * controls are 44 px tall and 16 px so iOS does not zoom on focus.
 */
export const inputClass =
  'block w-full rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 py-[9px] text-[13px] text-[var(--ink)] outline-none transition-colors focus-visible:border-[var(--gold-dim)] focus-visible:ring-2 focus-visible:ring-[var(--gold)]/30 max-md:min-h-11 max-md:text-base';

export const monoInputClass = `${inputClass} font-[family-name:var(--mono)]`;

/** Required fields carry the gold tint of the design. */
export const requiredInputClass = `${inputClass} border-[var(--gold-dim)] bg-[var(--gold-tint)]`;

/** Appended to an input class when the field has a validation error. */
export const invalidInputClass = 'border-[var(--danger)] focus-visible:ring-[var(--danger)]/30';

export const fieldRowClass = 'grid grid-cols-1 gap-3.5 sm:grid-cols-2';
export const fieldRow3Class = 'grid grid-cols-1 gap-3.5 sm:grid-cols-3';
