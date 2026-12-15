import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';

import { TemplateEdit } from '@/components/assignments/templates/TemplateEdit';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getAssignmentTemplate } from '@/lib/services/assignment-template-queries';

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

  return (
    <div className={themeFontClass}>
      <TemplateEdit
        mode="edit"
        teacherId={profileId}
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
