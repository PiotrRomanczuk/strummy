/**
 * "Contains" search as an `or()` filter — mirror of `lib/supabase/filter-pattern.ts` in the app, where the reasons
 * for the quotes and for `***=` are written down.
 *
 * This package compiles on its own (`rootDir: src`) and cannot import from the app, so the function is copied here.
 * `lib/supabase/filter-pattern.parity.test.ts` runs both over the same inputs and fails if they differ: change both
 * files together.
 */
const LITERAL_TEXT = '***=';

/** Longest search term kept; anything longer is not a search, it is noise. */
const MAX_SEARCH_LENGTH = 100;

/** Trimmed and capped by character (an emoji is not cut in half). Postgres text cannot hold a NUL. */
const searchTerm = (input: string): string =>
  [...input.replaceAll('\0', '').trim()].slice(0, MAX_SEARCH_LENGTH).join('');

const quoted = (value: string): string => `"${value.replace(/["\\]/g, '\\$&')}"`;

/**
 * Any of `columns` contains `input`, in any letter case: the argument of `.or()`. Null when there is nothing to
 * search for; skip the filter then.
 */
export function containsFilter(
  columns: readonly string[],
  input: string | null | undefined
): string | null {
  const term = searchTerm(input ?? '');
  if (!term) return null;
  const value = quoted(LITERAL_TEXT + term);
  return columns.map((column) => `${column}.imatch.${value}`).join(',');
}
