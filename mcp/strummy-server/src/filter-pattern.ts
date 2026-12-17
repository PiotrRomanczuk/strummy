/**
 * User-typed text inside a PostgREST `or()` filter — mirror of
 * `lib/supabase/filter-pattern.ts` in the app.
 *
 * This package compiles on its own (`rootDir: src`) and cannot import from the
 * app, so the cleaner is copied here. `lib/supabase/filter-pattern.parity.test.ts`
 * runs both implementations over the same inputs and fails if they differ:
 * change both files together.
 *
 * `,` starts another condition, `(` `)` group them, `"` `\` quote and escape;
 * `%`, `_` and `*` are LIKE wildcards. Removing all of them keeps the search a
 * plain "contains" match.
 */
const FILTER_SYNTAX = /[\\%_*,()"]/g;

/** Longest search term kept; anything longer is not a search, it is noise. */
const MAX_SEARCH_LENGTH = 100;

/**
 * The search term with filter syntax and LIKE wildcards removed, trimmed and
 * capped. Empty when nothing searchable is left — callers skip the filter then.
 */
export function cleanSearchTerm(input: string): string {
  return input.replace(FILTER_SYNTAX, '').trim().slice(0, MAX_SEARCH_LENGTH);
}
