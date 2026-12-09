/**
 * @jest-environment node
 */

import { canReadStudent, studentCardAccess } from './student-card-access';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));

/** Answers `teacher_teaches_student`; the real check runs against the dev DB in the .rls suite. */
function client(teaches: boolean) {
  const rpc = jest.fn().mockResolvedValue({ data: teaches, error: null });
  return { rpc } as never as Parameters<typeof canReadStudent>[0] & { rpc: jest.Mock };
}

const admin = { profileId: 'admin-1', isAdmin: true, isTeacher: false };
const teacher = { profileId: 'teacher-a', isAdmin: false, isTeacher: true };
const student = { profileId: 'student-1', isAdmin: false, isTeacher: false };

describe('student-card-access', () => {
  it('canReadStudent: admin always, without asking the database', async () => {
    const c = client(false);
    await expect(canReadStudent(c, admin, 'student-1')).resolves.toBe(true);
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('canReadStudent: a teacher only their own student', async () => {
    await expect(canReadStudent(client(true), teacher, 'student-1')).resolves.toBe(true);
    await expect(canReadStudent(client(false), teacher, 'student-2')).resolves.toBe(false);
  });

  it('canReadStudent: a student only themselves; no profile is refused', async () => {
    const c = client(true);
    await expect(canReadStudent(c, student, 'student-1')).resolves.toBe(true);
    await expect(canReadStudent(c, student, 'student-2')).resolves.toBe(false);
    await expect(canReadStudent(c, { ...student, profileId: null }, 'student-1')).resolves.toBe(
      false
    );
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('studentCardAccess: show for admin and own teacher, not-found for a foreign one', async () => {
    await expect(studentCardAccess(client(false), admin, 's')).resolves.toBe('show');
    await expect(studentCardAccess(client(true), teacher, 's')).resolves.toBe('show');
    await expect(studentCardAccess(client(false), teacher, 's')).resolves.toBe('not-found');
  });

  it('studentCardAccess: a student is redirected from their own card, not-found elsewhere', async () => {
    await expect(studentCardAccess(client(true), student, 'student-1')).resolves.toBe('redirect');
    await expect(studentCardAccess(client(true), student, 'student-2')).resolves.toBe('not-found');
  });
});
