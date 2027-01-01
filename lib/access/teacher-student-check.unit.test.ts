/**
 * @jest-environment node
 */

import { canActOnStudent, mayTeachStudentAs, teachesStudent } from './teacher-student-check';

jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));

type Answer = { data: unknown; error: { message: string } | null };

/** `teaches` answers teacher_teaches_student; nothing else may be read. */
function client(teaches: Answer) {
  const rpc = jest.fn().mockResolvedValue(teaches);
  const from = jest.fn();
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

  // The database answers "active link with this teacher": no link, an ended
  // link and another teacher's active link all come back as false.
  it.each([
    ['no link at all', no],
    ['an ended link', no],
    ["another teacher's active link", no],
  ])('mayTeachStudentAs: a teacher is refused for a student with %s', async (_case, answer) => {
    const c = client(answer);
    await expect(mayTeachStudentAs(c, teacherA, 'student-x')).resolves.toBe(false);
    expect(c.rpc).toHaveBeenCalledWith('teacher_teaches_student', {
      _teacher_id: 'teacher-a',
      _student_id: 'student-x',
    });
    expect(c.from).not.toHaveBeenCalled();
  });

  it('mayTeachStudentAs: a teacher is allowed for an own active student', async () => {
    await expect(mayTeachStudentAs(client(yes), teacherA, 'student-a')).resolves.toBe(true);
  });

  it.each([
    ['an admin', { profileId: 'admin-1', isAdmin: true }],
    ['an admin who also teaches', { profileId: 'teacher-a', isAdmin: true }],
  ])('mayTeachStudentAs: %s is allowed without asking', async (_case, actor) => {
    const c = client(no);
    await expect(mayTeachStudentAs(c, actor, 'student-x')).resolves.toBe(true);
    expect(c.rpc).not.toHaveBeenCalled();
  });

  it('mayTeachStudentAs: refused without a profile and when the lookup errors', async () => {
    const none = { profileId: null, isAdmin: false };
    await expect(mayTeachStudentAs(client(yes), none, 's')).resolves.toBe(false);
    const failing = client({ data: null, error: { message: 'boom' } });
    await expect(mayTeachStudentAs(failing, teacherA, 's')).resolves.toBe(false);
  });
});
