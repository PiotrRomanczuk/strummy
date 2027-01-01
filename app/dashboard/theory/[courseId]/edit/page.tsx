import { notFound, redirect } from 'next/navigation';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { CourseForm } from '@/components/theory';
import { getTheoryCourse } from '@/app/dashboard/theory/actions';
import { mayEditCourse } from '@/app/dashboard/theory/theory-course-author';

export default async function EditCoursePage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const { courseId } = await params;
  const caller = await getUserWithRolesSSR();
  if (!caller.isAdmin && !caller.isTeacher) redirect('/dashboard/theory');

  const course = await getTheoryCourse(courseId);
  if (!course) notFound();
  if (!mayEditCourse(caller, course)) redirect(`/dashboard/theory/${courseId}`);

  return (
    <CourseForm
      mode="edit"
      courseId={courseId}
      coverImageUrl={course.cover_image_url ?? undefined}
      defaultValues={{
        title: course.title,
        description: course.description ?? '',
        level: course.level,
        is_published: course.is_published,
      }}
    />
  );
}
