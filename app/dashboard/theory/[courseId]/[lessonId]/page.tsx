import { notFound, redirect } from 'next/navigation';
import { ChapterReader } from '@/components/theory';
import { ChapterNotFound } from '@/components/theory/reader/ChapterReader.NotFound';
import {
  computeChapterPosition,
  type ChapterListItem,
} from '@/components/theory/reader/chapter-reader.helpers';
import { getTheoryLesson, getTheoryCourse } from '@/app/dashboard/theory/actions';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;

  const { user, isAdmin, isTeacher, isStudent } = await getUserWithRolesSSR();
  if (!user) {
    redirect(`/sign-in?redirect=/dashboard/theory/${courseId}/${lessonId}`);
  }
  if (!isAdmin && !isTeacher && !isStudent) {
    redirect('/dashboard');
  }

  const [lesson, course] = await Promise.all([
    getTheoryLesson(lessonId),
    getTheoryCourse(courseId),
  ]);

  if (!course) notFound();

  // Staff read drafts; a student sees only published chapters, in the reader and in prev/next.
  const canEdit = isAdmin || isTeacher;
  const position = computeChapterPosition(
    (course.lessons ?? []) as ChapterListItem[],
    lessonId,
    canEdit
  );

  if (!lesson || lesson.course_id !== courseId || !position.isFound) {
    return <ChapterNotFound href={`/dashboard/theory/${courseId}`} isCourse />;
  }

  return (
    <ChapterReader
      courseId={courseId}
      courseTitle={course.title}
      lesson={{
        id: lesson.id,
        title: lesson.title,
        excerpt: lesson.excerpt,
        content: lesson.content,
        is_published: lesson.is_published,
      }}
      position={position}
      canEdit={canEdit}
    />
  );
}
