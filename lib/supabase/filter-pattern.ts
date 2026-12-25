/**
 * "Contains" search over text columns, as an `or()` filter. The text is matched as it was typed; it is never read as
 * syntax. Two layers would read it so:
 *
 *  - PostgREST parses `or(title.op.x,author.op.x)` as a small expression: `,` starts another condition, `(` `)` group
 *    them, so a search for `x,id.gt.0` would add a condition of its own. The value is therefore always in double
 *    quotes, where only `"` and `\` have a meaning, and both are escaped.
 *  - `%` and `_` are LIKE wildcards, and PostgREST turns `*` into `%` with no way to escape it. So the match is not a
 *    LIKE but a case-insensitive regular expression that starts with `***=`: Postgres then takes all the rest as
 *    literal text.
 *
 * For an exact value (an e-mail), use separate `.eq()` calls instead: they send the value as a parameter.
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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `student_id = id OR teacher_id = id` for a lesson query, or null when `id`
 * is not a UUID. The id usually comes from a query string; a valid UUID cannot
 * carry filter syntax, anything else is refused by the caller.
 */
export function participantFilter(id: string): string | null {
  return UUID.test(id) ? `student_id.eq.${id},teacher_id.eq.${id}` : null;
}

/**
 * The value for `.filter(column, 'imatch', …)` that matches exactly this text in any letter case. `ilike` is not that:
 * for it "A_", "A%" and "A*" also equal "AB", and a backslash equals nothing.
 */
export const sameText = (text: string): string =>
  `^${text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}$`;
