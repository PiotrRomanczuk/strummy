import {
  clampUsersPage,
  parseUsersListParams,
  usersListRoleColumn,
  USERS_MAX_PAGE_SIZE,
  USERS_PAGE_SIZE,
} from './UsersListParamsSchema';

describe('parseUsersListParams', () => {
  it('reads a full address', () => {
    expect(
      parseUsersListParams({
        search: ' anna ',
        role: 'parent',
        studentStatus: 'active',
        active: 'false',
        page: '3',
      })
    ).toEqual({
      search: 'anna',
      role: 'parent',
      studentStatus: 'active',
      active: 'false',
      page: 3,
    });
  });

  it('drops values that do not fit instead of failing', () => {
    expect(
      parseUsersListParams({ role: 'owner', active: 'yes', page: 'abc', search: '  ' })
    ).toEqual({
      search: undefined,
      role: undefined,
      studentStatus: undefined,
      active: undefined,
      page: 1,
    });
  });

  it('takes the first of repeated params and defaults the page', () => {
    expect(parseUsersListParams({ role: ['teacher', 'admin'] })).toMatchObject({
      role: 'teacher',
      page: 1,
    });
  });

  it('rejects page 0 back to the first page', () => {
    expect(parseUsersListParams({ page: '0' }).page).toBe(1);
  });
});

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
