import { notFound, redirect } from 'next/navigation';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { TheoryLessonForm } from '@/components/theory';
import { getTheoryCourse } from '@/app/dashboard/theory/actions';

export default async function NewLessonPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const { isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!isAdmin && !isTeacher) redirect(`/dashboard/theory/${courseId}`);

  const course = await getTheoryCourse(courseId);
  if (!course) notFound();

  return <TheoryLessonForm courseId={courseId} courseTitle={course.title} mode="create" />;
}
