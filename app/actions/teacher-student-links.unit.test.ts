import { endCollaboration } from './teacher-student-links';

const mockRoles = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockRoles() }));

jest.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

const mockEnd = jest.fn();
jest.mock('@/lib/services/teacher-students', () => ({
  endTeacherStudentLink: (...args: unknown[]) => mockEnd(...args),
}));

const STUDENT = '11111111-1111-4111-8111-111111111111';
const OTHER_TEACHER = '22222222-2222-4222-8222-222222222222';
const teacher = { user: { id: 'u1' }, profileId: 'p1', isAdmin: false, isTeacher: true };

beforeEach(() => {
  jest.clearAllMocks();
  mockRoles.mockResolvedValue({ ...teacher, isDevelopment: false });
  mockEnd.mockResolvedValue({ ended: 1, error: null });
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
