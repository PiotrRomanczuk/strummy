import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { LessonForm } from '@/components/lessons/form/LessonForm';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getSongOptions, getStudentOptions } from '@/lib/services/lesson-form-data';
import { themeFontClass } from '@/components/shared/fonts.constants';

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function NewLessonPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/lessons/new');
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard/lessons');
  }

  const [params, students, songs] = await Promise.all([
    searchParams,
    getStudentOptions(profileId, isAdmin),
    getSongOptions(),
  ]);

  // `?studentId=` lets a student page's "Schedule lesson" carry its student over.
  // Only honoured if the id is one this teacher may actually schedule for.
  const requested = Array.isArray(params.studentId) ? params.studentId[0] : params.studentId;
  const defaultStudentId = students.some((s) => s.id === requested) ? requested : undefined;

  return (
    <div className={themeFontClass}>
      <LessonForm
        mode="create"
        students={students}
        songs={songs}
        defaultStudentId={defaultStudentId}
        defaultRepeatWeekly={params.repeat === 'weekly'}
      />
    </div>
  );
}
