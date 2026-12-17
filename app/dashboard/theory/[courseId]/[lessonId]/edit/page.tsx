import { notFound, redirect } from 'next/navigation';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { TheoryLessonForm } from '@/components/theory';
import { getTheoryCourse, getTheoryLesson } from '@/app/dashboard/theory/actions';

export default async function EditLessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;
  const { isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!isAdmin && !isTeacher) redirect(`/dashboard/theory/${courseId}/${lessonId}`);

  const [lesson, course] = await Promise.all([
    getTheoryLesson(lessonId),
    getTheoryCourse(courseId),
  ]);
  if (!lesson || !course || lesson.course_id !== courseId) notFound();

  return (
    <TheoryLessonForm
      courseId={courseId}
      courseTitle={course.title}
      mode="edit"
      lessonId={lessonId}
      defaultValues={{
        title: lesson.title,
        content: lesson.content,
        excerpt: lesson.excerpt ?? '',
        is_published: lesson.is_published,
      }}
    />
  );
}
