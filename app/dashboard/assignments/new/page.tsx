import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { AssignmentCreate } from '@/components/assignments/create/AssignmentCreate';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getSongOptions, getStudentOptions } from '@/lib/services/lesson-form-data';
import { getAssignmentLesson } from '@/lib/services/assignment-lesson';
import { getAssignmentTemplates } from '@/lib/services/assignment-template-queries';

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function NewAssignmentPage({ searchParams }: { searchParams: SearchParams }) {
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/assignments/new');
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard/assignments');
  }

  const params = await searchParams;
  const [lesson, students, songs, templates] = await Promise.all([
    getAssignmentLesson({ profileId, isAdmin, isTeacher }, single(params.lessonId)),
    getStudentOptions(profileId, isAdmin),
    getSongOptions(),
    SHOW_ASSIGNMENT_EXTRAS ? getAssignmentTemplates() : undefined,
  ]);

  // `?studentId=` and `?lessonId=` prefill the form. Only honour them for a
  // student this teacher can assign to; otherwise the form opens empty.
  const canAssignTo = (id?: string) => students.some((s) => s.id === id);
  const requestedStudentId = single(params.studentId);

  return (
    <div className={themeFontClass}>
      <AssignmentCreate
        mode="create"
        students={students}
        songs={songs}
        templates={templates}
        defaultStudentId={canAssignTo(requestedStudentId) ? requestedStudentId : undefined}
        lesson={canAssignTo(lesson?.studentId) ? lesson : undefined}
      />
    </div>
  );
}
