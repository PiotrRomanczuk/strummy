import { notFound, redirect } from 'next/navigation';
import { ChapterReader, type ChapterNav } from '@/components/theory';
import { ChapterLocked } from '@/components/theory/reader/ChapterReader.Locked';
import { ChapterNotFound } from '@/components/theory/reader/ChapterReader.NotFound';
import {
  computeChapterPosition,
  type ChapterListItem,
} from '@/components/theory/reader/chapter-reader.helpers';
import {
  resumeChapter,
  toOutline,
  type OutlineChapter,
} from '@/components/theory/theory-progress.helpers';
import { getTheoryLesson, getTheoryCourse } from '@/app/dashboard/theory/actions';
import { toChapterQuestion } from '@/components/theory/questions';
import { getCourseOutline } from '@/lib/services/theory-progress';
import { getLessonQuestions } from '@/lib/services/theory-questions';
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

  // Staff read drafts and every chapter. A student reads published chapters in
  // order: the outline lists them all, RLS returns the text of the open ones only.
  const canEdit = isAdmin || isTeacher;
  const [lesson, course, outlineRows, questionRows] = await Promise.all([
    getTheoryLesson(lessonId),
    getTheoryCourse(courseId),
    canEdit ? [] : getCourseOutline(courseId),
    // The student's own thread under this chapter; staff answer on the course page.
    canEdit ? [] : getLessonQuestions(lessonId),
  ]);

  if (!course) notFound();

  const outline = toOutline(outlineRows);
  const chapters: ChapterListItem[] = canEdit
    ? ((course.lessons ?? []) as ChapterListItem[])
    : outline.map((c) => ({ ...c, is_published: true }));
  const position = computeChapterPosition(chapters, lessonId, canEdit);
  const notFoundView = <ChapterNotFound href={`/dashboard/theory/${courseId}`} isCourse />;

  if (!position.isFound) return notFoundView;

  const current = outline.find((c) => c.id === lessonId);
  if (current?.state === 'locked') {
    return <ChapterLocked courseId={courseId} resumeId={resumeChapter(outline)?.id ?? null} />;
  }
  if (!lesson || lesson.course_id !== courseId) return notFoundView;

  const progress = current && studentProgress(outline, current, position.next);
  const isNextOpen = canEdit || progress?.isNextOpen === true;

  return (
    <ChapterReader
      courseId={courseId}
      courseTitle={course.title}
      lesson={lesson}
      position={isNextOpen ? position : { ...position, next: null }}
      canEdit={canEdit}
      progress={progress}
      questions={canEdit ? undefined : questionRows.map(toChapterQuestion)}
    />
  );
}

/** The student's state of this chapter and whether the one after it is open yet. */
function studentProgress(
  outline: OutlineChapter[],
  current: OutlineChapter,
  next: ChapterNav | null
) {
  const nextState = outline.find((c) => c.id === next?.id)?.state;
  return {
    isDone: current.state === 'done',
    next,
    isNextOpen: nextState !== undefined && nextState !== 'locked',
  };
}
