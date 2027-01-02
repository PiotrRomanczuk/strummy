import type { User } from '@supabase/supabase-js';

import { CONTACT } from '@/app/privacy/privacy.data';

import { isActiveProfile, loadAuthedProfile } from './loadAuthedProfile';

/**
 * Guards the auth-id vs profile-id distinction.
 *
 * Migration 20260727110000 ("S2") made `handle_new_user` mint a profile with
 * `id = gen_random_uuid()`, linked to the account by `user_id`. This loader was
 * still matching the auth id against `profiles.id`, so every account created
 * after that migration resolved to null — no roles, and the dashboard role gate
 * bounced them to /onboarding forever.
 *
 * The fake client therefore finds the row by `user_id` only, and like the
 * database it returns only the selected columns: a flag the loader stops asking
 * for is missing here too. The same lookup on real rows, with a person
 * deactivated by an admin: lib/auth/deactivated-access.rls.test.ts.
 */

const AUTH_ID = 'aaaaaaaa-0000-4000-a000-000000000001';
const PROFILE_ID = 'bbbbbbbb-1111-4000-a000-000000000002';

/** The part of `row` that a select of `columns` returns. */
function pick(row: Record<string, unknown>, columns: string) {
  const selected = columns.split(',').map((column) => column.trim());
  return Object.fromEntries(Object.entries(row).filter(([column]) => selected.includes(column)));
}

/** Answers only for `user_id`, and only with the selected columns. */
function mockClient(row: Record<string, unknown> | null) {
  const client = {
    from: () => ({
      select: (columns: string) => ({
        eq: (column: string, value: unknown) => ({
          // maybeSingle semantics: an unmatched filter is "no row", never
          // an error. The S2 world: only a user_id match finds the row.
          maybeSingle: async () =>
            row && column === 'user_id' && value === AUTH_ID
              ? { data: pick(row, columns), error: null }
              : { data: null, error: null },
        }),
      }),
    }),
  };
  return { client };
}

/** A client whose lookup fails outright (network / PostgREST error). */
function mockErrorClient(message: string) {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: { message } }),
        }),
      }),
    }),
  };
}

const mockCreateAdminClient = jest.fn();
jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: (opts?: unknown) => mockCreateAdminClient(opts),
}));

// `fetchProfileRow` is wrapped in React's `cache`, which memoizes per request.
// Outside a request scope it passes through, but reset between tests anyway so
// one test's lookup can't answer another's.
jest.mock('react', () => ({
  ...jest.requireActual('react'),
  cache: (fn: unknown) => fn,
}));

const user = { id: AUTH_ID } as User;

describe('loadAuthedProfile', () => {
  beforeEach(() => jest.clearAllMocks());

  it('finds the profile by user_id when its id differs from the auth id (post-S2 account)', async () => {
    const { client } = mockClient({
      id: PROFILE_ID, // deliberately NOT equal to AUTH_ID
      is_admin: false,
      is_teacher: false,
      is_student: true,
      is_parent: true,
      is_development: true,
    });
    mockCreateAdminClient.mockReturnValue(client);

    const result = await loadAuthedProfile(user);

    // Before the fix this returned null — the account had no roles at all and
    // the dashboard bounced it to /onboarding.
    expect(result?.profileId).toBe(PROFILE_ID);
    expect(result?.roles).toEqual({ isAdmin: false, isTeacher: false, isStudent: true });
    expect(result?.flags).toEqual({ isParent: true, isDevelopment: true });
  });

  // One column at a time: a demo student must not read as a parent, nor a teacher as an admin.
  it.each([
    ['is_admin', { isAdmin: true }, {}],
    ['is_teacher', { isTeacher: true }, {}],
    ['is_student', { isStudent: true }, {}],
    ['is_parent', {}, { isParent: true }],
    ['is_development', {}, { isDevelopment: true }],
  ])('reads %s into its own field, and no other', async (column, roles, flags) => {
    const { client } = mockClient({
      id: PROFILE_ID,
      is_admin: false,
      is_teacher: false,
      is_student: false,
      is_parent: false,
      is_development: false,
      [column]: true,
    });
    mockCreateAdminClient.mockReturnValue(client);

    await expect(loadAuthedProfile(user)).resolves.toMatchObject({
      roles: { isAdmin: false, isTeacher: false, isStudent: false, ...roles },
      flags: { isParent: false, isDevelopment: false, ...flags },
    });
  });

  // The owner's address too: a role once came from the address alone.
  it.each([
    ['any address', 'person@example.test'],
    ['the address of the owner', CONTACT],
  ])('returns null when no profile is linked to the account, with %s', async (_whose, email) => {
    const { client } = mockClient(null);
    mockCreateAdminClient.mockReturnValue(client);

    await expect(loadAuthedProfile({ ...user, email })).resolves.toBeNull();
  });

  it('throws when the lookup errors — infra failure must not read as "no profile"', async () => {
    // Returning null here would let a transient query error impersonate
    // "account has no profile": the dashboard would bounce a valid session
    // to /onboarding and withApiAuth would 403 it. Fail loud instead.
    mockCreateAdminClient.mockReturnValue(mockErrorClient('connection reset'));

    await expect(loadAuthedProfile(user)).rejects.toThrow(
      /profile lookup failed: connection reset/
    );
  });

  it('coerces null role columns to false rather than leaking null', async () => {
    const { client } = mockClient({
      id: PROFILE_ID,
      is_admin: null,
      is_teacher: null,
      is_student: null,
      is_parent: null,
      is_development: null,
    });
    mockCreateAdminClient.mockReturnValue(client);

    const result = await loadAuthedProfile(user);

    expect(result?.roles).toEqual({ isAdmin: false, isTeacher: false, isStudent: false });
    expect(result?.flags).toEqual({ isParent: false, isDevelopment: false });
  });

  it('passes forceRemote through to the admin client', async () => {
    const { client } = mockClient(null);
    mockCreateAdminClient.mockReturnValue(client);

    await loadAuthedProfile(user, { forceRemote: true });

    expect(mockCreateAdminClient).toHaveBeenCalledWith({ forceRemote: true });
  });

  // OpenProject #4060: the gates refuse a deactivated person on this flag, so a
  // token issued before the deactivation stops working at once.
  describe('isActive', () => {
    const row = (overrides: Record<string, unknown>) => ({
      id: PROFILE_ID,
      is_admin: false,
      is_teacher: true,
      is_student: false,
      is_parent: false,
      is_development: false,
      is_active: true,
      deleted_at: null,
      ...overrides,
    });

    it.each([
      ['an active profile', {}, true],
      ['a deactivated profile', { is_active: false, deleted_at: '2026-12-23T10:00:00Z' }, false],
      ['a profile with is_active false only', { is_active: false }, false],
      ['a soft-deleted profile', { deleted_at: '2026-12-23T10:00:00Z' }, false],
    ])('is %s -> %s', async (_name, overrides, expected) => {
      const { client } = mockClient(row(overrides));
      mockCreateAdminClient.mockReturnValue(client);

      const result = await loadAuthedProfile(user);

      expect(result?.isActive).toBe(expected);
      expect(result?.profileId).toBe(PROFILE_ID);
    });
  });
});

describe('isActiveProfile', () => {
  it.each([
    [{ is_active: true, deleted_at: null }, true],
    [{ is_active: false, deleted_at: null }, false],
    [{ is_active: true, deleted_at: '2026-12-23T10:00:00Z' }, false],
    [{ is_active: false, deleted_at: '2026-12-23T10:00:00Z' }, false],
  ])('%o -> %s', (row, expected) => {
    expect(isActiveProfile(row)).toBe(expected);
  });
});
