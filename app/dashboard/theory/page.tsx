import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { CourseList } from '@/components/theory';
import { getCourseReaders } from '@/lib/services/theory-course-students';
import { withPublishedChapterCounts } from '@/lib/services/theory-progress';
import { getTheoryCourses } from './actions';
import { mayEditCourse, mayGiveCourse } from './theory-course-author';

type Caller = Awaited<ReturnType<typeof getUserWithRolesSSR>>;
type Courses = Awaited<ReturnType<typeof getTheoryCourses>>;

export default async function TheoryPage() {
  const [courses, caller] = await Promise.all([getTheoryCourses(), getUserWithRolesSSR()]);

  const isStaff = caller.isAdmin || caller.isTeacher;
  // RLS gives a student only the chapters already open to them.
  const shown = isStaff
    ? await withStudentCounts(courses, caller)
    : await withPublishedChapterCounts(courses);

  return <CourseList courses={shown} isStaff={isStaff} />;
}

/**
 * The number of students on the courses the caller gives, the same people as on
 * the course page. The others get none: RLS hides who has them, and a zero
 * would read as "nobody".
 */
async function withStudentCounts(courses: Courses, caller: Caller) {
  const given = courses.filter((course) => mayGiveCourse(caller, course));
  const readers = await getCourseReaders(given.map((course) => course.id));
  return courses.map((course) => {
    if (!readers || !given.includes(course)) return course;
    const canEdit = mayEditCourse(caller, course);
    const students = (readers.get(course.id) ?? []).filter(
      (id) => canEdit || id !== caller.profileId
    );
    return { ...course, student_count: students.length };
  });
}
