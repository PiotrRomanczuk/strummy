import { notFound, redirect } from 'next/navigation';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { TheoryLessonForm } from '@/components/theory';
import { getTheoryCourse } from '@/app/dashboard/theory/actions';
import { mayEditCourse } from '@/app/dashboard/theory/theory-course-author';

export default async function NewLessonPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const caller = await getUserWithRolesSSR();
  if (!caller.isAdmin && !caller.isTeacher) redirect(`/dashboard/theory/${courseId}`);

  const course = await getTheoryCourse(courseId);
  if (!course) notFound();
  if (!mayEditCourse(caller, course)) redirect(`/dashboard/theory/${courseId}`);

  return <TheoryLessonForm courseId={courseId} courseTitle={course.title} mode="create" />;
}
