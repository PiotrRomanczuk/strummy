import { mayEditCourse, mayGiveCourse } from './theory-course-author';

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

describe('mayGiveCourse', () => {
  const starter = { created_by: 'teacher-a', is_starter: true, is_published: true };
  const other = { ...teacher, profileId: 'teacher-b' };

  it('every teacher gives the published starter course', () => {
    expect(mayGiveCourse(other, starter)).toBe(true);
    expect(mayGiveCourse(other, { ...starter, is_published: false })).toBe(false);
  });

  it('an ordinary course is given by whoever may edit it', () => {
    const ordinary = { ...starter, is_starter: false };
    expect(mayGiveCourse(teacher, ordinary)).toBe(true);
    expect(mayGiveCourse(other, ordinary)).toBe(false);
  });

  it('a student gives nothing', () => {
    expect(mayGiveCourse({ ...other, isTeacher: false }, starter)).toBe(false);
  });
});
