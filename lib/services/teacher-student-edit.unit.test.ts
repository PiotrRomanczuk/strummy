/**
 * @jest-environment node
 */
import { canEditStudent, toTeacherChanges, updateOwnStudent } from './teacher-student-edit';

type Target = { is_student: boolean; is_admin: boolean; is_teacher: boolean } | null;

function mockDb(link: { student_id: string } | null, target: Target) {
  const result = (table: string) => ({ data: table === 'teacher_students' ? link : target });
  const from = jest.fn((table: string) => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      limit: () => builder,
      maybeSingle: () => Promise.resolve(result(table)),
    };
    return builder;
  });
  return { from, db: { from } as unknown as Parameters<typeof canEditStudent>[2] };
}

const STUDENT = { is_student: true, is_admin: false, is_teacher: false };
const teacher = { profileId: 'teacher-1', isAdmin: false, isTeacher: true };

describe('canEditStudent (#1178)', () => {
  it('lets an admin edit anyone without a lookup', async () => {
    const { from, db } = mockDb(null, null);
    await expect(
      canEditStudent({ profileId: 'a', isAdmin: true, isTeacher: false }, 's', db)
    ).resolves.toBe(true);
    expect(from).not.toHaveBeenCalled();
  });

  it('lets a teacher edit a student they teach', async () => {
    const { db } = mockDb({ student_id: 's' }, STUDENT);
    await expect(canEditStudent(teacher, 's', db)).resolves.toBe(true);
  });

  it("refuses another teacher's student", async () => {
    const { db } = mockDb(null, STUDENT);
    await expect(canEditStudent(teacher, 's', db)).resolves.toBe(false);
  });

  it('refuses a taught profile that is also staff', async () => {
    const { db } = mockDb({ student_id: 's' }, { ...STUDENT, is_teacher: true });
    await expect(canEditStudent(teacher, 's', db)).resolves.toBe(false);
  });

  it('refuses a student viewer', async () => {
    const { from, db } = mockDb({ student_id: 's' }, STUDENT);
    await expect(
      canEditStudent({ profileId: 's', isAdmin: false, isTeacher: false }, 's', db)
    ).resolves.toBe(false);
    expect(from).not.toHaveBeenCalled();
  });
});

describe('toTeacherChanges', () => {
  it('maps the card fields and archive to columns and drops empty values', () => {
    expect(
      toTeacherChanges({
        full_name: 'Ana',
        phone: '123',
        skillLevel: 'beginner',
        instrument: '',
        studentStatus: 'archived',
        goals: 'barre chords',
      })
    ).toEqual({
      full_name: 'Ana',
      phone: '123',
      skill_level: 'beginner',
      student_status: 'archived',
      notes: 'barre chords',
    });
  });
});

describe('updateOwnStudent: the teacher note write path (#1096)', () => {
  type Db = Parameters<typeof updateOwnStudent>[0];
  const fakeDb = (error: { code: string; message: string } | null) => {
    const rpc = jest.fn().mockResolvedValue({ data: null, error });
    return { rpc, db: { rpc } as unknown as Db };
  };

  it('sends the "Goals / notes" text as notes to teacher_update_student', async () => {
    const { rpc, db } = fakeDb(null);
    await expect(updateOwnStudent(db, 's', { goals: 'barre chords' })).resolves.toEqual({
      error: null,
      isForbidden: false,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('teacher_update_student', {
      p_student_id: 's',
      p_changes: { notes: 'barre chords' },
    });
  });

  it('sends no notes key when the goals are blank, so a stored note is not touched', async () => {
    const { rpc, db } = fakeDb(null);
    await updateOwnStudent(db, 's', { full_name: 'Ana', goals: '   ' });
    expect(rpc).toHaveBeenCalledWith('teacher_update_student', {
      p_student_id: 's',
      p_changes: { full_name: 'Ana' },
    });
  });

  it('reports a refusal by the database as forbidden, any other error as not', async () => {
    const refused = fakeDb({ code: '42501', message: 'teacher_update_student: not your student' });
    await expect(updateOwnStudent(refused.db, 's', { goals: 'x' })).resolves.toEqual({
      error: 'teacher_update_student: not your student',
      isForbidden: true,
    });
    const broken = fakeDb({ code: '22P02', message: 'invalid input' });
    await expect(updateOwnStudent(broken.db, 's', { goals: 'x' })).resolves.toEqual({
      error: 'invalid input',
      isForbidden: false,
    });
  });
});
