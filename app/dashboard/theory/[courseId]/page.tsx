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
import { getTheoryCourse, getCourseAccess, getStudentsList } from '@/app/dashboard/theory/actions';

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;

  const [course, { isAdmin, isTeacher }, t] = await Promise.all([
    getTheoryCourse(courseId),
    getUserWithRolesSSR(),
    getTranslations('Theory'),
  ]);

  if (!course) notFound();

  const isStaff = isAdmin || isTeacher;
  const [accessList, students] = isStaff
    ? await Promise.all([getCourseAccess(courseId), getStudentsList()])
    : [[], []];

  const lessons = (course.lessons ?? []) as TheoryChapterRow[];
  const firstLesson = lessons[0];

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 max-md:pb-28 sm:px-8">
      <CourseDetailHeader
        courseId={courseId}
        title={course.title}
        description={course.description}
        level={course.level}
        isPublished={course.is_published}
        chapterCount={lessons.length}
        isStaff={isStaff}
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
        <CourseDetailChapters courseId={courseId} chapters={lessons} isStaff={isStaff} />
        {isStaff && (
          <CourseAccessManager courseId={courseId} accessList={accessList} students={students} />
        )}
      </div>

      {!isStaff && firstLesson && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <Button className="w-full" asChild>
            <Link href={`/dashboard/theory/${courseId}/${firstLesson.id}`}>
              {t('courseDetailStartFirst')}
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
