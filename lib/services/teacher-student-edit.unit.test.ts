/**
 * @jest-environment node
 */
import { canEditStudent, toTeacherChanges } from './teacher-student-edit';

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
