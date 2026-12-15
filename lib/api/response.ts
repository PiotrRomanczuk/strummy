import { NextResponse } from 'next/server';

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;

export interface PageParams {
  page: number;
  limit: number;
  /** Zero-based row offset: `(page - 1) * limit`. */
  offset: number;
}

interface PageOptions {
  defaultLimit?: number;
  maxLimit?: number;
}

type ParamValue = string | number | null | undefined;

// A whole number >= 1, else null (NaN, '', 'abc', 0, negative all mean "absent").
function toPositiveInt(value: ParamValue): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed)) return null;
  const whole = Math.floor(parsed);
  return whole >= 1 ? whole : null;
}

/**
 * `page` / `limit` from a query string, always safe: a missing, non-numeric,
 * zero or negative value falls back (page 1, the default limit) and a `limit`
 * above `maxLimit` is clamped, never rejected.
 */
export function parsePagination(
  params: { page?: ParamValue; limit?: ParamValue },
  options: PageOptions = {}
): PageParams {
  const maxLimit = options.maxLimit ?? MAX_PAGE_SIZE;
  const defaultLimit = Math.min(options.defaultLimit ?? DEFAULT_PAGE_SIZE, maxLimit);
  const page = toPositiveInt(params.page) ?? 1;
  const limit = Math.min(toPositiveInt(params.limit) ?? defaultLimit, maxLimit);
  return { page, limit, offset: (page - 1) * limit };
}

export function parsePaginationFromUrl(
  searchParams: URLSearchParams,
  options?: PageOptions
): PageParams {
  return parsePagination(
    { page: searchParams.get('page'), limit: searchParams.get('limit') },
    options
  );
}

interface ListMeta {
  total: number;
  page?: number;
  limit?: number;
}

function buildPagination(meta: ListMeta): Pagination {
  const page = meta.page ?? 1;
  const limit = meta.limit ?? meta.total;
  const totalPages = limit > 0 ? Math.ceil(meta.total / limit) : 1;
  return { page, limit, total: meta.total, totalPages };
}

export function createListResponse<K extends string, T>(
  key: K,
  items: T[],
  meta: ListMeta
): { [P in K]: T[] } & { pagination: Pagination } {
  return {
    [key]: items,
    pagination: buildPagination(meta),
  } as { [P in K]: T[] } & { pagination: Pagination };
}

export function listResponse<K extends string, T>(
  key: K,
  items: T[],
  meta: ListMeta,
  status = 200
): NextResponse {
  return NextResponse.json(createListResponse(key, items, meta), { status });
}
