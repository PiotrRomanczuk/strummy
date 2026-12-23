import { isCalendarDate } from './StartDateSchema';
import { UsersApiPagingSchema } from './UsersListParamsSchema';

describe('isCalendarDate', () => {
  it.each(['2026-01-31', '2028-02-29', '1900-01-01', '2100-12-31'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each([
    '2026-13-01',
    '2026-00-10',
    '2026-02-29',
    '2026-04-31',
    '1899-12-31',
    '2101-01-01',
    '2026-1-1',
    '',
  ])('refuses %p', (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });
});

describe('UsersApiPagingSchema', () => {
  it('defaults to 50 from 0', () => {
    expect(UsersApiPagingSchema.parse({})).toEqual({ limit: 50, offset: 0 });
  });

  it('keeps whole numbers inside the bounds', () => {
    expect(UsersApiPagingSchema.parse({ limit: '200', offset: '0' })).toEqual({
      limit: 200,
      offset: 0,
    });
  });

  it.each([
    { limit: '0' },
    { limit: '201' },
    { limit: '-1' },
    { limit: 'NaN' },
    { offset: '-5' },
    { offset: '1.5' },
  ])('refuses %p', (params) => {
    expect(UsersApiPagingSchema.safeParse(params).success).toBe(false);
  });
});
