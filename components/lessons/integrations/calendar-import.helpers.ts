const pad = (n: number): string => String(n).padStart(2, '0');

/** Local `yyyy-MM-dd` (the value of an `<input type="date">`). */
export const toDateInputValue = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * 1 September of the current school year: this year from September on,
 * last year before that. The import used to start at a fixed 2024-01-01.
 */
export const defaultImportStart = (now: Date): string => {
  const year = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${year}-09-01`;
};
