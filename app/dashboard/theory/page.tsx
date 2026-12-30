import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { CourseList } from '@/components/theory';
import { withPublishedChapterCounts } from '@/lib/services/theory-progress';
import { getTheoryCourses } from './actions';

export default async function TheoryPage() {
  const [courses, { isAdmin, isTeacher }] = await Promise.all([
    getTheoryCourses(),
    getUserWithRolesSSR(),
  ]);

  const isStaff = isAdmin || isTeacher;
  // RLS gives a student only the chapters already open to them.
  const shown = isStaff ? courses : await withPublishedChapterCounts(courses);

  return <CourseList courses={shown} isStaff={isStaff} />;
}
