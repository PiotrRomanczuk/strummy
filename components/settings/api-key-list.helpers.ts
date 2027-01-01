import type { ApiKey } from './api-key-manager.types';

/** Columns of the keys list that sort, in display order. */
export const SORT_KEYS = ['name', 'created_at', 'last_used_at', 'is_active'] as const;
export type ApiKeySortKey = (typeof SORT_KEYS)[number];

const isSortKey = (value: string): value is ApiKeySortKey =>
  (SORT_KEYS as readonly string[]).includes(value);

const compare = (a: ApiKey, b: ApiKey, key: ApiKeySortKey): number => {
  const x = a[key];
  const y = b[key];
  if (x === y) return 0;
  if (x === null) return -1;
  if (y === null) return 1;
  if (typeof x === 'boolean' && typeof y === 'boolean') return Number(x) - Number(y);
  return String(x).localeCompare(String(y));
};

/**
 * Orders keys by the `?sort=` value of the list (`name` ascending, `-name`
 * descending). Anything else keeps the order the API returned.
 */
export const sortApiKeys = (keys: ApiKey[], sort: string): ApiKey[] => {
  const isDesc = sort.startsWith('-');
  const key = isDesc ? sort.slice(1) : sort;
  if (!isSortKey(key)) return keys;
  const sign = isDesc ? -1 : 1;
  return [...keys].sort((a, b) => sign * compare(a, b, key));
};
