import { assignStudentToTeacher, endCollaboration } from './teacher-student-links';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';

const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));

jest.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

const mockEnd = jest.fn();
jest.mock('@/lib/services/teacher-students', () => ({
  endTeacherStudentLink: (...args: unknown[]) => mockEnd(...args),
}));

const mockInsert = jest.fn();
jest.mock('@/lib/services/teacher-student-assign', () => ({
  insertTeacherStudentLink: (...args: unknown[]) => mockInsert(...args),
}));

const STUDENT = '11111111-1111-4111-8111-111111111111';
const OTHER_TEACHER = '22222222-2222-4222-8222-222222222222';
const teacher = { user: { id: 'u1' }, profileId: 'p1', isAdmin: false, isTeacher: true };

beforeEach(() => {
  jest.clearAllMocks();
  mockRoles.mockResolvedValue({ ...teacher, isDevelopment: false });
  mockEnd.mockResolvedValue({ ended: 1, error: null });
  mockInsert.mockResolvedValue({ status: 'assigned' });
});

describe('endCollaboration', () => {
  it("ends the caller's own link", async () => {
    await expect(endCollaboration({ studentId: STUDENT })).resolves.toEqual({});
    expect(mockEnd).toHaveBeenCalledWith(expect.anything(), 'p1', STUDENT);
  });

  it('ignores a teacherId from a non-admin', async () => {
    await endCollaboration({ studentId: STUDENT, teacherId: OTHER_TEACHER });
    expect(mockEnd).toHaveBeenCalledWith(expect.anything(), 'p1', STUDENT);
  });

  it("lets an admin end another teacher's link", async () => {
    mockRoles.mockResolvedValue({ ...teacher, isAdmin: true, isDevelopment: false });
    await endCollaboration({ studentId: STUDENT, teacherId: OTHER_TEACHER });
    expect(mockEnd).toHaveBeenCalledWith(expect.anything(), OTHER_TEACHER, STUDENT);
  });

  it('refuses a student', async () => {
    mockRoles.mockResolvedValue({ ...teacher, isTeacher: false, isDevelopment: false });
    await expect(endCollaboration({ studentId: STUDENT })).resolves.toEqual({ error: 'Forbidden' });
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('rejects a malformed id', async () => {
    await expect(endCollaboration({ studentId: 'x' })).resolves.toEqual({
      error: 'Invalid input',
    });
  });

  it('says so when there was nothing to end', async () => {
    mockEnd.mockResolvedValue({ ended: 0, error: null });
    await expect(endCollaboration({ studentId: STUDENT })).resolves.toEqual({
      error: 'No active collaboration with this student',
    });
  });
});

describe('assignStudentToTeacher', () => {
  const admin = { ...teacher, isAdmin: true, isTeacher: false, isDevelopment: false };
  const input = { studentId: STUDENT, teacherId: OTHER_TEACHER };

  beforeEach(() => mockRoles.mockResolvedValue(admin));

  it('lets an admin assign the student to the named teacher', async () => {
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ status: 'assigned' });
    expect(mockInsert).toHaveBeenCalledWith(expect.anything(), OTHER_TEACHER, STUDENT);
  });

  it('is idempotent: a repeat answers already_active', async () => {
    mockInsert.mockResolvedValue({ status: 'already_active' });
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ status: 'already_active' });
  });

  it.each([
    ['a teacher', { ...teacher, isDevelopment: false }, 'Forbidden'],
    ['a student', { ...teacher, isTeacher: false, isDevelopment: false }, 'Forbidden'],
    ['an anonymous caller', { user: null, profileId: null }, 'Unauthorized'],
    ['an admin demo account', { ...admin, isDevelopment: true }, TEST_ACCOUNT_MUTATION_ERROR],
  ])('refuses %s', async (_who, roles, error) => {
    mockRoles.mockResolvedValue(roles);
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ error });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it.each([
    ['not_an_active_teacher', 'The chosen person is not an active teacher'],
    ['not_a_student', 'This profile is not an active student'],
    ['failed', 'Could not assign the student'],
  ])('maps the refusal %s to a fixed text', async (refusal, error) => {
    mockInsert.mockResolvedValue({ refusal });
    await expect(assignStudentToTeacher(input)).resolves.toEqual({ error });
  });

  it('rejects a missing or malformed teacher id', async () => {
    const invalid = { error: 'Invalid input' };
    await expect(assignStudentToTeacher({ studentId: STUDENT })).resolves.toEqual(invalid);
    await expect(assignStudentToTeacher({ ...input, teacherId: 'x' })).resolves.toEqual(invalid);
    expect(mockInsert).not.toHaveBeenCalled();
  });
});
