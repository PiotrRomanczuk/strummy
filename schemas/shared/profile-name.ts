import { z } from 'zod';

export const FIRST_NAME_MAX = 100;
export const LAST_NAME_MAX = 100;
export const FULL_NAME_MAX = 120;

/** Same rule as the sign-up trigger: `trim(concat_ws(' ', first, last))`, or `null` when both are empty. */
export function deriveFullName(first: string | null, last: string | null): string | null {
  const joined = [first, last]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ');
  return joined === '' ? null : joined;
}

export const FirstNameSchema = z.string().trim().max(FIRST_NAME_MAX);
export const LastNameSchema = z.string().trim().max(LAST_NAME_MAX);
export const FullNameSchema = z.string().trim().min(1).max(FULL_NAME_MAX);
