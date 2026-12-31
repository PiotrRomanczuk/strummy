import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import {
  CourseAccessManager,
  CourseDetailChapters,
  CourseDetailHeader,
  CourseDetailMore,
  type TheoryChapterRow,
} from '@/components/theory';
import { CourseDetailResume } from '@/components/theory/CourseDetail.Resume';
import { CourseUnavailable } from '@/components/theory/course-detail/CourseDetail.Unavailable';
import { CourseQuestions, toCourseQuestions } from '@/components/theory/questions';
import {
  countDone,
  resumeChapter,
  summariseProgress,
  toOutline,
} from '@/components/theory/theory-progress.helpers';
import { getTheoryCourse, getCourseAccess, getStudentsList } from '@/app/dashboard/theory/actions';
import { mayEditCourse, mayGiveCourse } from '@/app/dashboard/theory/theory-course-author';
import { isPublishedCourse, onlyTaughtBy } from '@/lib/services/theory-course-students';
import { getCourseOutline, getProgressRows } from '@/lib/services/theory-progress';
import { getCourseQuestions } from '@/lib/services/theory-questions';

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;

  const [course, caller, t] = await Promise.all([
    getTheoryCourse(courseId),
    getUserWithRolesSSR(),
    getTranslations('Theory'),
  ]);

  const isStaff = caller.isAdmin || caller.isTeacher;
  if (!course) {
    if (!isStaff && (await isPublishedCourse(courseId)))
      return <CourseUnavailable reason="notGiven" />;
    notFound();
  }

  // Another teacher only reads the course; the starter course they also give to
  // their own students. RLS hides the questions and access list of the rest from
  // them; an empty list would read as "nobody has asked".
  const canEdit = mayEditCourse(caller, course);
  const canGive = mayGiveCourse(caller, course);
  const [access, allStudents] = canGive
    ? await Promise.all([getCourseAccess(courseId), getStudentsList()])
    : [[], []];
  // A teacher who is also somebody's student does not run the course for themselves.
  const accessList = canEdit ? access : access.filter((a) => a.profile_id !== caller.profileId);
  const students = canEdit ? allStudents : await onlyTaughtBy(caller.profileId, allStudents);

  const staffLessons = (course.lessons ?? []) as TheoryChapterRow[];
  const { outline, lessons, states, start, progress, questions } = await loadChapters(
    courseId,
    isStaff,
    canGive,
    staffLessons
  );

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 max-md:pb-20 md:px-8">
      <CourseDetailHeader
        courseId={courseId}
        title={course.title}
        description={course.description}
        level={course.level}
        isPublished={course.is_published}
        isStarter={course.is_starter}
        chapterCount={lessons.length}
        isStaff={isStaff}
        canEdit={canEdit}
        moreActions={
          <CourseDetailMore
            courseId={courseId}
            title={course.title}
            description={course.description}
            coverImageUrl={course.cover_image_url}
            level={course.level}
            isPublished={course.is_published}
            chapterCount={lessons.length}
            studentCount={accessList.length}
          />
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {!isStaff && !start && <CourseDetailResume courseId={courseId} outline={outline} />}
          <CourseDetailChapters
            courseId={courseId}
            chapters={lessons}
            isStaff={isStaff}
            canEdit={canEdit}
            states={states}
          />
          {canGive && <CourseQuestions courseId={courseId} questions={questions} />}
        </div>
        {canGive && (
          <CourseAccessManager
            courseId={courseId}
            accessList={accessList}
            students={students}
            progress={progress}
            chapterCount={staffLessons.filter((l) => l.is_published).length}
          />
        )}
      </div>

      {start && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background/95 p-3 backdrop-blur md:hidden">
          <Button className="w-full" asChild>
            <Link href={`/dashboard/theory/${courseId}/${start.id}`}>
              {t('courseDetailStartFirst')}
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Staff see every chapter; whoever gives the course to students also their
 * progress and the questions asked under it. A student sees the published
 * ones, each with its state: RLS hides locked chapters, so their titles come
 * from the outline.
 */
async function loadChapters(
  courseId: string,
  isStaff: boolean,
  canGive: boolean,
  staffLessons: TheoryChapterRow[]
) {
  if (isStaff) {
    const ids = staffLessons.map((l) => l.id);
    const [rows, asked] = await Promise.all([
      canGive ? getProgressRows(ids) : [],
      canGive ? getCourseQuestions(ids) : [],
    ]);
    const progress = Object.fromEntries(summariseProgress(staffLessons, rows));
    const questions = toCourseQuestions(asked, staffLessons);
    return {
      outline: [],
      lessons: staffLessons,
      states: undefined,
      start: null,
      progress,
      questions,
    };
  }
  const outline = toOutline(await getCourseOutline(courseId));
  return {
    outline,
    lessons: outline.map((c): TheoryChapterRow => ({ ...c, is_published: true })),
    states: Object.fromEntries(outline.map((c) => [c.id, c.state])),
    start: countDone(outline) === 0 ? resumeChapter(outline) : null,
    progress: {},
    questions: [],
  };
}
