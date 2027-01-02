import {
  clampUsersPage,
  usersListRoleColumn,
  UsersApiPagingSchema,
  USERS_MAX_PAGE_SIZE,
  USERS_PAGE_SIZE,
} from './UsersListParamsSchema';

describe('clampUsersPage', () => {
  it('keeps sane values', () => {
    expect(clampUsersPage(2, USERS_PAGE_SIZE)).toEqual({ page: 2, pageSize: 50 });
  });

  it('clamps nonsense to page 1 and the page-size bounds', () => {
    expect(clampUsersPage(Number.NaN, 0)).toEqual({ page: 1, pageSize: 1 });
    expect(clampUsersPage(-4, 10_000)).toEqual({ page: 1, pageSize: USERS_MAX_PAGE_SIZE });
  });
});

describe('usersListRoleColumn', () => {
  it.each([
    ['admin', 'is_admin'],
    ['teacher', 'is_teacher'],
    ['student', 'is_student'],
    ['parent', 'is_parent'],
    ['shadow', 'is_shadow'],
  ])('maps %s to %s', (role, column) => {
    expect(usersListRoleColumn(role)).toBe(column);
  });

  it('returns undefined for no or an unknown role', () => {
    expect(usersListRoleColumn(undefined)).toBeUndefined();
    expect(usersListRoleColumn('owner')).toBeUndefined();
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
