/**
 * setStudentFeature — input checks, the caller's right to the student, and the
 * write itself. The database side (RLS) is in student-features.rls.test.ts.
 *
 * @see app/actions/student-features.ts
 */
import { setStudentFeature } from './student-features';

const mockSession = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockSession() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('server-only', () => ({}));

const mockCanAct = jest.fn();
jest.mock('@/lib/access/teacher-student-check', () => ({
  canActOnStudent: (...args: unknown[]) => mockCanAct(...args),
}));

const mockUpsert = jest.fn();
const mockDeleteEqs = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({ from: () => ({ upsert: mockUpsert, delete: mockDelete }) })
  ),
}));

const STUDENT = '11111111-1111-4111-8111-111111111111';

const signIn = (flags: Record<string, boolean> = {}) =>
  mockSession.mockResolvedValue({
    user: { id: 'auth-1' },
    profileId: 'teacher-1',
    isAdmin: false,
    isTeacher: true,
    isStudent: false,
    isParent: false,
    isDevelopment: false,
    ...flags,
  });

const input = (over: Record<string, unknown> = {}) => ({
  studentId: STUDENT,
  feature: 'chord-map',
  isEnabled: true,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  signIn();
  mockCanAct.mockResolvedValue(true);
  mockUpsert.mockResolvedValue({ error: null });
  mockDeleteEqs.mockResolvedValue({ error: null });
  mockDelete.mockReturnValue({
    eq: () => ({ eq: (...args: unknown[]) => mockDeleteEqs(...args) }),
  });
});

describe('setStudentFeature', () => {
  it.each([
    ['an unknown feature key', { feature: 'not-a-feature' }],
    ['a malformed student id', { studentId: 'nope' }],
    ['a non-boolean flag', { isEnabled: 'yes' }],
  ])('refuses %s before reading the session', async (_name, over) => {
    await expect(setStudentFeature(input(over))).resolves.toEqual({ error: 'Invalid input' });
    expect(mockSession).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('refuses a student id nobody can act on (does not exist or not theirs), on and off', async () => {
    mockCanAct.mockResolvedValue(false);
    for (const isEnabled of [true, false]) {
      await expect(setStudentFeature(input({ isEnabled }))).resolves.toEqual({
        error: 'Forbidden',
      });
    }
    expect(mockUpsert).not.toHaveBeenCalled();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('asks the shared relation helper about the caller and the student', async () => {
    await setStudentFeature(input());
    expect(mockCanAct).toHaveBeenCalledWith(
      expect.anything(),
      { profileId: 'teacher-1', isAdmin: false },
      STUDENT
    );
  });

  it('turns a feature on and off for a permitted caller', async () => {
    await expect(setStudentFeature(input())).resolves.toEqual({});
    expect(mockUpsert).toHaveBeenCalledWith(
      { student_id: STUDENT, feature_key: 'chord-map', enabled_by: 'teacher-1' },
      expect.anything()
    );
    await expect(setStudentFeature(input({ isEnabled: false }))).resolves.toEqual({});
    expect(mockDeleteEqs).toHaveBeenCalledWith('feature_key', 'chord-map');
  });

  it('toggling twice in a row stays successful and idempotent', async () => {
    await expect(setStudentFeature(input())).resolves.toEqual({});
    await expect(setStudentFeature(input())).resolves.toEqual({});
    await expect(setStudentFeature(input({ isEnabled: false }))).resolves.toEqual({});
    await expect(setStudentFeature(input({ isEnabled: false }))).resolves.toEqual({});
    expect(mockUpsert).toHaveBeenCalledTimes(2);
    expect(mockUpsert.mock.calls[0][1]).toMatchObject({ ignoreDuplicates: true });
  });

  it('reports a failed write with fixed text, not the database message', async () => {
    mockUpsert.mockResolvedValue({ error: { code: '23503', message: 'secret detail' } });
    await expect(setStudentFeature(input())).resolves.toEqual({ error: 'Could not save' });
  });

  it('refuses a student caller and an anonymous caller', async () => {
    signIn({ isTeacher: false, isStudent: true });
    await expect(setStudentFeature(input())).resolves.toEqual({ error: 'Forbidden' });
    mockSession.mockResolvedValue({ user: null, profileId: null });
    await expect(setStudentFeature(input())).resolves.toEqual({ error: 'Unauthorized' });
    expect(mockCanAct).not.toHaveBeenCalled();
  });

  it('refuses a demo account before any check or write', async () => {
    signIn({ isDevelopment: true });
    const result = await setStudentFeature(input());
    expect(result).toEqual({ error: expect.any(String) });
    expect(mockCanAct).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
