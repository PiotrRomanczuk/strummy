/**
 * @jest-environment node
 */

import { canActOnStudent, mayTeachStudentAs, teachesStudent } from './teacher-student-check';

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));

type Answer = { data: unknown; error: { message: string } | null };

/** `teaches` answers teacher_teaches_student; `links` are the teacher_students rows. */
function client(teaches: Answer, links: Answer = { data: [], error: null }) {
  const rpc = jest.fn().mockResolvedValue(teaches);
  const chain = {
    select: () => chain,
    eq: () => chain,
    limit: () => Promise.resolve(links),
  };
  const from = jest.fn(() => chain);
  return { rpc, from } as never as Parameters<typeof teachesStudent>[0] & {
    rpc: jest.Mock;
    from: jest.Mock;
  };
}

const yes: Answer = { data: true, error: null };
const no: Answer = { data: false, error: null };
const teacherA = { profileId: 'teacher-a', isAdmin: false };

describe('teacher-student-check', () => {
  it('teachesStudent asks the database function with both profile ids', async () => {
    const c = client(yes);
    await expect(teachesStudent(c, 'teacher-a', 'student-1')).resolves.toBe(true);
    expect(c.rpc).toHaveBeenCalledWith('teacher_teaches_student', {
      _teacher_id: 'teacher-a',
      _student_id: 'student-1',
    });
  });

  it('fails closed on an error', async () => {
    const c = client({ data: null, error: { message: 'boom' } });
    await expect(teachesStudent(c, 'teacher-a', 'student-1')).resolves.toBe(false);
  });

  it("canActOnStudent: A is refused on B's student, allowed on their own", async () => {
    await expect(canActOnStudent(client(no), teacherA, 'student-b')).resolves.toBe(false);
    await expect(canActOnStudent(client(yes), teacherA, 'student-a')).resolves.toBe(true);
  });

  it('canActOnStudent: an admin is never asked; a missing profile is refused', async () => {
    const c = client(no);
    await expect(canActOnStudent(c, { profileId: 'x', isAdmin: true }, 's')).resolves.toBe(true);
    expect(c.rpc).not.toHaveBeenCalled();
    await expect(canActOnStudent(c, { profileId: null, isAdmin: false }, 's')).resolves.toBe(false);
  });

  it('mayTeachStudentAs: refused when another teacher teaches the student', async () => {
    const c = client(no, { data: [{ teacher_id: 'teacher-b' }], error: null });
    await expect(mayTeachStudentAs(c, teacherA, 'student-b')).resolves.toBe(false);
    expect(c.from).toHaveBeenCalledWith('teacher_students');
  });

  it('mayTeachStudentAs: allowed for an own student or one nobody teaches yet', async () => {
    await expect(mayTeachStudentAs(client(yes), teacherA, 'student-a')).resolves.toBe(true);
    await expect(mayTeachStudentAs(client(no), teacherA, 'student-new')).resolves.toBe(true);
  });

  it('mayTeachStudentAs: fails closed when the "nobody" lookup errors', async () => {
    const c = client(no, { data: null, error: { message: 'boom' } });
    await expect(mayTeachStudentAs(c, teacherA, 'student-x')).resolves.toBe(false);
  });
});
