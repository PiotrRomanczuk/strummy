import { parseLogsQuery } from './query';

const parse = (qs: string) => parseLogsQuery(new URLSearchParams(qs));

describe('parseLogsQuery', () => {
  it('defaults to page 1, limit 50 and no filters', () => {
    expect(parse('')).toEqual({
      success: true,
      query: { page: 1, limit: 50, offset: 0 },
    });
  });

  it('keeps valid filters and pagination', () => {
    const result = parse('level=warn&prefix=cron:x&since=2026-12-01T00:00:00Z&page=3&limit=20');
    expect(result).toEqual({
      success: true,
      query: {
        level: 'warn',
        prefix: 'cron:x',
        since: '2026-12-01T00:00:00Z',
        page: 3,
        limit: 20,
        offset: 40,
      },
    });
  });

  it('clamps limit=99999 to 200 instead of rejecting', () => {
    const result = parse('limit=99999');
    expect(result.success && result.query.limit).toBe(200);
  });

  it('falls back on garbage page and limit', () => {
    const result = parse('page=-1&limit=abc');
    expect(result).toEqual({ success: true, query: { page: 1, limit: 50, offset: 0 } });
  });

  it('rejects an invalid filter with field errors', () => {
    const result = parse('level=fatal&since=yesterday');
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(Object.keys(result.fieldErrors).sort()).toEqual(['level', 'since']);
    }
  });
});
