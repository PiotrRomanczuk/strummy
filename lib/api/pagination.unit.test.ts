import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  listResponse,
  parsePagination,
  parsePaginationFromUrl,
} from './response';
import { isActionError, type ActionResult } from './action-result';

describe('parsePagination', () => {
  it('defaults to page 1 and the default limit', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: DEFAULT_PAGE_SIZE, offset: 0 });
  });

  it('accepts valid values and derives the offset', () => {
    expect(parsePagination({ page: '3', limit: '20' })).toEqual({ page: 3, limit: 20, offset: 40 });
    expect(parsePagination({ page: 2, limit: 10 })).toEqual({ page: 2, limit: 10, offset: 10 });
  });

  it('clamps a limit above the cap instead of throwing', () => {
    expect(parsePagination({ limit: '99999' }).limit).toBe(MAX_PAGE_SIZE);
    expect(parsePagination({ limit: MAX_PAGE_SIZE + 1 }).limit).toBe(MAX_PAGE_SIZE);
    expect(parsePagination({ limit: MAX_PAGE_SIZE }).limit).toBe(MAX_PAGE_SIZE);
  });

  it.each(['abc', '', '  ', '0', '-5', 'NaN', 'Infinity', '0.4'])(
    'falls back to safe values for %p',
    (bad) => {
      expect(parsePagination({ page: bad, limit: bad })).toEqual({
        page: 1,
        limit: DEFAULT_PAGE_SIZE,
        offset: 0,
      });
    }
  );

  it('floors fractional values and treats null as absent', () => {
    expect(parsePagination({ page: '2.9', limit: '7.9' })).toEqual({
      page: 2,
      limit: 7,
      offset: 7,
    });
    expect(parsePagination({ page: null, limit: null }).page).toBe(1);
  });

  it('honours custom default and max, keeping the default under the max', () => {
    expect(parsePagination({}, { defaultLimit: 20, maxLimit: 100 }).limit).toBe(20);
    expect(parsePagination({ limit: '500' }, { maxLimit: 100 }).limit).toBe(100);
    expect(parsePagination({}, { defaultLimit: 500, maxLimit: 100 }).limit).toBe(100);
  });

  it('reads page and limit from URLSearchParams', () => {
    const params = new URLSearchParams('page=2&limit=99999');
    expect(parsePaginationFromUrl(params)).toEqual({
      page: 2,
      limit: MAX_PAGE_SIZE,
      offset: MAX_PAGE_SIZE,
    });
    expect(parsePaginationFromUrl(new URLSearchParams())).toEqual({
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
      offset: 0,
    });
  });
});

describe('listResponse', () => {
  it('returns the named resource and pagination, never `data`', async () => {
    const response = listResponse('logs', [{ id: 'a' }], { total: 120, page: 2, limit: 50 }, 200);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.logs).toEqual([{ id: 'a' }]);
    expect(body.pagination).toEqual({ page: 2, limit: 50, total: 120, totalPages: 3 });
    expect(body).not.toHaveProperty('data');
  });
});

describe('isActionError', () => {
  it('narrows an error result', () => {
    const result: ActionResult<{ id: string }> = { error: 'Forbidden' } as ActionResult<{
      id: string;
    }>;
    expect(isActionError(result)).toBe(true);
    if (isActionError(result)) expect(result.error).toBe('Forbidden');
  });

  it('lets a value through', () => {
    const result: ActionResult<{ id: string }> = { id: '1' };
    expect(isActionError(result)).toBe(false);
  });

  it.each([null, undefined, 'error', 42, { error: 1 }, { error: null }, {}])(
    'rejects %p',
    (value) => {
      expect(isActionError(value)).toBe(false);
    }
  );
});
