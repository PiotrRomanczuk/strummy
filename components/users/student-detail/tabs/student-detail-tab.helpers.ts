/** Tab keys of the student card, in display order. The key is the `?tab=` value. */
export const STUDENT_TAB_KEYS = [
  'overview',
  'lessons',
  'repertoire',
  'skills',
  'practice',
  'billing',
] as const;

export type StudentTabKey = (typeof STUDENT_TAB_KEYS)[number];

export const DEFAULT_STUDENT_TAB: StudentTabKey = 'overview';

/**
 * The tab a `?tab=` value stands for. Anything unknown, or a tab this viewer
 * does not have (billing for a non-staff viewer, practice log with the flag
 * off), falls back to the overview.
 */
export const parseStudentTab = (
  value: string | null | undefined,
  allowed: readonly StudentTabKey[]
): StudentTabKey => {
  const match = allowed.find((key) => key === value);
  return match ?? DEFAULT_STUDENT_TAB;
};

/** URL of the same page with `?tab=` set; the default tab drops the parameter. */
export const studentTabHref = (
  pathname: string,
  search: URLSearchParams | string,
  tab: StudentTabKey
): string => {
  const params = new URLSearchParams(typeof search === 'string' ? search : search.toString());
  if (tab === DEFAULT_STUDENT_TAB) params.delete('tab');
  else params.set('tab', tab);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
};
