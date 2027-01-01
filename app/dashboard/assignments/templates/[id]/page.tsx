import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';

import { exerciseOptions } from '@/components/assignments/checklist/checklist-exercise.helpers';
import { TemplateEdit } from '@/components/assignments/templates/TemplateEdit';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getAssignmentTemplate } from '@/lib/services/assignment-template-queries';
import { getSongOptions } from '@/lib/services/lesson-form-data';

type PageProps = { params: Promise<{ id: string }> };

export default async function EditAssignmentTemplatePage({ params }: PageProps) {
  const { id } = await params;
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect(`/sign-in?redirect=/dashboard/assignments/templates/${id}`);
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard/assignments');
  }

  // RLS already hides other teachers' templates; the owner check here keeps
  // the page right even if the read ever goes through a wider client.
  const template = await getAssignmentTemplate(id);
  if (!template || (!isAdmin && template.teacherId !== profileId)) {
    notFound();
  }

  const exercises = exerciseOptions(await getSongOptions());

  return (
    <div className={themeFontClass}>
      <TemplateEdit
        mode="edit"
        teacherId={profileId}
        exercises={exercises}
        initial={{
          id: template.id,
          title: template.title,
          description: template.description,
          checklist: template.checklist,
        }}
      />
    </div>
  );
}
