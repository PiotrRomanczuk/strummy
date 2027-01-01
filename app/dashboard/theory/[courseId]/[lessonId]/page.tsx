import { notFound, redirect } from 'next/navigation';
import { ChapterReader, type ChapterNav } from '@/components/theory';
import { CourseUnavailable } from '@/components/theory/course-detail/CourseDetail.Unavailable';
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
import { mayEditCourse } from '@/app/dashboard/theory/theory-course-author';
import { toChapterQuestion } from '@/components/theory/questions';
import { isPublishedCourse } from '@/lib/services/theory-course-students';
import { getCourseOutline } from '@/lib/services/theory-progress';
import { getLessonQuestions } from '@/lib/services/theory-questions';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;

  const caller = await getUserWithRolesSSR();
  const { user, isAdmin, isTeacher, isStudent } = caller;
  if (!user) {
    redirect(`/sign-in?redirect=/dashboard/theory/${courseId}/${lessonId}`);
  }
  if (!isAdmin && !isTeacher && !isStudent) redirect('/dashboard');

  // Staff read drafts and every chapter. A student reads published chapters in
  // order: the outline lists them all, RLS returns the text of the open ones only.
  const isStaff = isAdmin || isTeacher;
  const [lesson, course, outlineRows, questionRows] = await Promise.all([
    getTheoryLesson(lessonId),
    getTheoryCourse(courseId),
    isStaff ? [] : getCourseOutline(courseId),
    // The student's own thread under this chapter; staff answer on the course page.
    isStaff ? [] : getLessonQuestions(lessonId),
  ]);

  if (!course) {
    if (!isStaff && (await isPublishedCourse(courseId)))
      return <CourseUnavailable reason="notGiven" />;
    notFound();
  }

  const outline = toOutline(outlineRows);
  const chapters: ChapterListItem[] = isStaff
    ? ((course.lessons ?? []) as ChapterListItem[])
    : outline.map((c) => ({ ...c, is_published: true }));
  const position = computeChapterPosition(chapters, lessonId, isStaff);
  const notFoundView = <ChapterNotFound href={`/dashboard/theory/${courseId}`} isCourse />;

  if (!position.isFound) return notFoundView;

  const current = outline.find((c) => c.id === lessonId);
  if (current?.state === 'locked') {
    return <ChapterLocked courseId={courseId} resumeId={resumeChapter(outline)?.id ?? null} />;
  }
  if (!lesson || lesson.course_id !== courseId) return notFoundView;

  const progress = current && studentProgress(outline, current, position.next);
  const isNextOpen = isStaff || progress?.isNextOpen === true;

  return (
    <ChapterReader
      courseId={courseId}
      courseTitle={course.title}
      lesson={lesson}
      position={isNextOpen ? position : { ...position, next: null }}
      isStaff={isStaff}
      canEdit={mayEditCourse(caller, course)}
      progress={progress}
      questions={isStaff ? undefined : questionRows.map(toChapterQuestion)}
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
