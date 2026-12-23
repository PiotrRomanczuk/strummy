import type { UserListRow } from '@/lib/services/users-list-queries';
import {
  accountStateFor,
  activeTabFor,
  filtersForTab,
  hasAnyFilter,
  inviteAddressFor,
  nextLessonShort,
  queryFiltersFor,
  usersListHref,
} from './users-list.helpers';

const row = (over: Partial<UserListRow> = {}): UserListRow => ({
  id: 'u1',
  fullName: 'Ann Lee',
  email: 'ann@example.com',
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isShadow: false,
  isActive: true,
  inviteEmail: null,
  studentStatus: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  hasSignedIn: false,
  ...over,
});

describe('accountStateFor', () => {
  it('shadow profile with no sign-in is "none"', () => {
    expect(accountStateFor(row({ isShadow: true }))).toBe('none');
  });
  it('invited but never signed in is "invited"', () => {
    expect(accountStateFor(row())).toBe('invited');
  });
  it('signed in is "active"', () => {
    expect(accountStateFor(row({ hasSignedIn: true }))).toBe('active');
  });
  it('inactive account is "deactivated", even after sign-in', () => {
    expect(accountStateFor(row({ hasSignedIn: true, isActive: false }))).toBe('deactivated');
  });
});

describe('inviteAddressFor', () => {
  it('uses the invite address of a shadow row and the email of an invited one', () => {
    expect(inviteAddressFor(row({ isShadow: true, inviteEmail: 'real@example.com' }))).toBe(
      'real@example.com'
    );
    expect(inviteAddressFor(row())).toBe('ann@example.com');
  });
  it('is null for signed-in, deactivated or address-less rows', () => {
    expect(inviteAddressFor(row({ hasSignedIn: true }))).toBeNull();
    expect(inviteAddressFor(row({ isActive: false }))).toBeNull();
    expect(inviteAddressFor(row({ isShadow: true }))).toBeNull();
  });
});

describe('status tabs <-> URL parameters', () => {
  it('maps parameters to the open tab', () => {
    expect(activeTabFor({})).toBe('active');
    expect(activeTabFor({ role: 'shadow' })).toBe('unclaimed');
    expect(activeTabFor({ active: 'false' })).toBe('inactive');
    expect(activeTabFor({ studentStatus: 'archived' })).toBe('archived');
    expect(activeTabFor({ role: 'teacher' })).toBe('active');
  });

  it('builds the parameters of each tab and keeps search', () => {
    const f = { search: 'ann', role: 'student' };
    expect(usersListHref(filtersForTab(f, 'active'))).toBe(
      '/dashboard/users?search=ann&role=student'
    );
    expect(usersListHref(filtersForTab(f, 'unclaimed'))).toBe(
      '/dashboard/users?search=ann&role=shadow'
    );
    expect(usersListHref(filtersForTab(f, 'inactive'))).toBe(
      '/dashboard/users?search=ann&role=student&active=false'
    );
    expect(usersListHref(filtersForTab(f, 'archived'))).toBe(
      '/dashboard/users?search=ann&role=student&studentStatus=archived'
    );
  });

  it('leaving the unclaimed tab drops the shadow pseudo-role', () => {
    expect(usersListHref(filtersForTab({ role: 'shadow' }, 'active'))).toBe('/dashboard/users');
  });

  it('detects whether any filter is set', () => {
    expect(hasAnyFilter({})).toBe(false);
    expect(hasAnyFilter({ search: 'x' })).toBe(true);
  });
});

describe('queryFiltersFor', () => {
  it('hides only deactivated people on the default tab', () => {
    expect(queryFiltersFor({})).toEqual({ active: 'true' });
    expect(queryFiltersFor({ search: 'ola', role: 'teacher' })).toEqual({
      search: 'ola',
      role: 'teacher',
      active: 'true',
    });
  });

  it('limits the archived tab to students unless a role is chosen', () => {
    expect(queryFiltersFor({ studentStatus: 'archived' })).toEqual({
      studentStatus: 'archived',
      role: 'student',
    });
    expect(queryFiltersFor({ studentStatus: 'archived', role: 'student' })).toEqual({
      studentStatus: 'archived',
      role: 'student',
    });
  });

  it('leaves the inactive and unclaimed tabs as their URL sets them', () => {
    expect(queryFiltersFor({ active: 'false' })).toEqual({ active: 'false' });
    expect(queryFiltersFor({ role: 'shadow' })).toEqual({ role: 'shadow' });
  });
});

describe('nextLessonShort', () => {
  it('writes weekday and 24-hour studio time, without the Polish abbreviation dot', () => {
    // 15:00 UTC on a winter Tuesday is 16:00 in Warsaw.
    expect(nextLessonShort('2026-12-29T15:00:00Z', 'pl')).toBe('wt 16:00');
    expect(nextLessonShort('2026-12-29T15:00:00Z', 'en')).toBe('Tue 16:00');
  });
});
