import { mayEditCourse } from './theory-course-author';

const teacher = { isAdmin: false, isTeacher: true, profileId: 'teacher-a' };

describe('mayEditCourse', () => {
  it('the author and an admin may, another teacher may not', () => {
    const course = { created_by: 'teacher-a' };
    expect(mayEditCourse(teacher, course)).toBe(true);
    expect(mayEditCourse({ ...teacher, profileId: 'teacher-b' }, course)).toBe(false);
    expect(mayEditCourse({ isAdmin: true, isTeacher: false, profileId: 'admin' }, course)).toBe(
      true
    );
  });

  it('an author who is no longer a teacher may not', () => {
    expect(mayEditCourse({ ...teacher, isTeacher: false }, { created_by: 'teacher-a' })).toBe(
      false
    );
  });

  it('a course without an author belongs to admins only', () => {
    expect(mayEditCourse({ ...teacher, profileId: null }, { created_by: null })).toBe(false);
  });
});
