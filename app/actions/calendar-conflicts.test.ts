/**
 * Calendar conflict actions — the refusal and error paths. The real-database
 * checks (teacher B vs teacher A, student, anonymous) are in
 * calendar-conflicts.rls.test.ts; here the services are stubbed so the
 * failure branches can be reached.
 */
import {
  fetchPendingConflicts,
  resolveConflict,
  autoResolveOldConflictsAction,
} from './calendar-conflicts';

const mockGetPendingConflicts = jest.fn();
const mockResolveConflictManually = jest.fn();
const mockAutoResolveOldConflicts = jest.fn();
const mockIsConflictOwnedBy = jest.fn();

jest.mock('@/lib/services/sync-conflict-resolver', () => ({
  getPendingConflicts: (...args: unknown[]) => mockGetPendingConflicts(...args),
  resolveConflictManually: (...args: unknown[]) => mockResolveConflictManually(...args),
  autoResolveOldConflicts: (...args: unknown[]) => mockAutoResolveOldConflicts(...args),
}));
jest.mock('@/lib/services/sync-conflict-queries', () => ({
  isConflictOwnedBy: (...args: unknown[]) => mockIsConflictOwnedBy(...args),
}));

const supabaseClient = {};
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(supabaseClient)),
}));

const mockGetUserWithRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockGetUserWithRoles(),
}));

const USER_ID = 'aaaaaaaa-1111-4111-8111-111111111111';
// A claimed invite: the profile id differs from the auth id (#1079).
const PROFILE_ID = 'bbbbbbbb-2222-4222-8222-222222222222';
const CONFLICT_ID = 'cccccccc-3333-4333-8333-333333333333';

const session = (roles: { isTeacher?: boolean; isAdmin?: boolean; isStudent?: boolean }) => ({
  user: { id: USER_ID },
  profileId: PROFILE_ID,
  isTeacher: false,
  isAdmin: false,
  isStudent: false,
  isParent: false,
  isDevelopment: false,
  ...roles,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUserWithRoles.mockResolvedValue(session({ isTeacher: true }));
  mockIsConflictOwnedBy.mockResolvedValue(true);
});

describe('fetchPendingConflicts', () => {
  it('returns the unauthorized code without a session', async () => {
    mockGetUserWithRoles.mockResolvedValue({ user: null, profileId: '' });
    expect(await fetchPendingConflicts()).toEqual({ success: false, code: 'unauthorized' });
    expect(mockGetPendingConflicts).not.toHaveBeenCalled();
  });

  it('returns the forbidden code for a student', async () => {
    mockGetUserWithRoles.mockResolvedValue(session({ isStudent: true }));
    expect(await fetchPendingConflicts()).toEqual({ success: false, code: 'forbidden' });
    expect(mockGetPendingConflicts).not.toHaveBeenCalled();
  });

  it("returns the conflicts of the teacher's lessons, keyed by profile id (not auth id)", async () => {
    const conflicts = [{ id: 'c1', lesson_id: 'l1' }];
    mockGetPendingConflicts.mockResolvedValueOnce(conflicts);
    expect(await fetchPendingConflicts()).toEqual({ success: true, conflicts });
    expect(mockGetPendingConflicts).toHaveBeenCalledWith(supabaseClient, PROFILE_ID);
  });

  it('returns a code, not the server message, when the read fails', async () => {
    mockGetPendingConflicts.mockRejectedValueOnce(new Error('relation does not exist'));
    expect(await fetchPendingConflicts()).toEqual({ success: false, code: 'load_failed' });
  });
});

describe('resolveConflict', () => {
  it('refuses a caller without a session', async () => {
    mockGetUserWithRoles.mockResolvedValue({ user: null, profileId: '' });
    expect(await resolveConflict(CONFLICT_ID, 'use_local')).toEqual({
      success: false,
      error: 'Unauthorized',
    });
    expect(mockResolveConflictManually).not.toHaveBeenCalled();
  });

  it('refuses a student', async () => {
    mockGetUserWithRoles.mockResolvedValue(session({ isStudent: true }));
    expect(await resolveConflict(CONFLICT_ID, 'use_local')).toEqual({
      success: false,
      error: 'Forbidden',
    });
  });

  it('rejects a malformed id and an unknown resolution before any read', async () => {
    expect(await resolveConflict('not-a-uuid', 'use_local')).toEqual({
      success: false,
      error: 'Conflict not found',
    });
    expect(await resolveConflict(CONFLICT_ID, 'drop' as never)).toEqual({
      success: false,
      error: 'Invalid resolution',
    });
    expect(mockIsConflictOwnedBy).not.toHaveBeenCalled();
  });

  it("does not touch a conflict on another teacher's lesson", async () => {
    mockIsConflictOwnedBy.mockResolvedValueOnce(false);
    expect(await resolveConflict(CONFLICT_ID, 'use_remote')).toEqual({
      success: false,
      error: 'Conflict not found',
    });
    expect(mockIsConflictOwnedBy).toHaveBeenCalledWith(supabaseClient, CONFLICT_ID, PROFILE_ID);
    expect(mockResolveConflictManually).not.toHaveBeenCalled();
  });

  it('forwards the resolution to the service for the owner', async () => {
    mockResolveConflictManually.mockResolvedValueOnce({ success: true });
    expect(await resolveConflict(CONFLICT_ID, 'use_remote')).toEqual({ success: true });
    expect(mockResolveConflictManually).toHaveBeenCalledWith(
      supabaseClient,
      CONFLICT_ID,
      'use_remote'
    );
  });

  it('replaces a service error with fixed text', async () => {
    mockResolveConflictManually.mockResolvedValueOnce({ success: false, error: 'raw db text' });
    expect(await resolveConflict(CONFLICT_ID, 'use_local')).toEqual({
      success: false,
      error: 'Failed to resolve conflict',
    });
    mockResolveConflictManually.mockRejectedValueOnce(new Error('write fail'));
    expect(await resolveConflict(CONFLICT_ID, 'use_local')).toEqual({
      success: false,
      error: 'Failed to resolve conflict',
    });
  });
});

describe('autoResolveOldConflictsAction', () => {
  it('refuses a caller without a session', async () => {
    mockGetUserWithRoles.mockResolvedValue({ user: null, profileId: '' });
    expect(await autoResolveOldConflictsAction()).toEqual({
      success: false,
      error: 'Unauthorized',
    });
    expect(mockAutoResolveOldConflicts).not.toHaveBeenCalled();
  });

  it('returns the {resolved, failed} counts from the service', async () => {
    mockAutoResolveOldConflicts.mockResolvedValueOnce({ resolved: 4, failed: 1 });
    expect(await autoResolveOldConflictsAction()).toEqual({
      success: true,
      resolved: 4,
      failed: 1,
    });
  });

  it('reports failure with fixed text when the service throws', async () => {
    mockAutoResolveOldConflicts.mockRejectedValueOnce(new Error('disconnect'));
    expect(await autoResolveOldConflictsAction()).toEqual({
      success: false,
      error: 'Failed to auto-resolve conflicts',
    });
  });
});
