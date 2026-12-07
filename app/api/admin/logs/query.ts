import { z } from 'zod';
import { parsePaginationFromUrl, type PageParams } from '@/lib/api/response';

const QuerySchema = z.object({
  level: z.enum(['debug', 'info', 'warn', 'error']).optional(),
  prefix: z.string().min(1).max(100).optional(),
  since: z.string().datetime().optional(),
});

export type LogsQuery = z.infer<typeof QuerySchema> & PageParams;

export type LogsQueryResult =
  | { success: true; query: LogsQuery }
  | { success: false; fieldErrors: Record<string, string[] | undefined> };

/**
 * Filters are validated (a bad one is a 400); `page` / `limit` are bounded,
 * never rejected: a `limit` above the cap is clamped (lib/api/response.ts).
 */
export function parseLogsQuery(searchParams: URLSearchParams): LogsQueryResult {
  const parsed = QuerySchema.safeParse({
    level: searchParams.get('level') ?? undefined,
    prefix: searchParams.get('prefix') ?? undefined,
    since: searchParams.get('since') ?? undefined,
  });
  if (!parsed.success) {
    return { success: false, fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return { success: true, query: { ...parsed.data, ...parsePaginationFromUrl(searchParams) } };
}
