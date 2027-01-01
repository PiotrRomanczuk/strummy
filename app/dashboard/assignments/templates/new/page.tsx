import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { exerciseOptions } from '@/components/assignments/checklist/checklist-exercise.helpers';
import { TemplateEdit } from '@/components/assignments/templates/TemplateEdit';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getSongOptions } from '@/lib/services/lesson-form-data';

export default async function NewAssignmentTemplatePage() {
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/assignments/templates/new');
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard/assignments');
  }

  const exercises = exerciseOptions(await getSongOptions());

  return (
    <div className={themeFontClass}>
      <TemplateEdit mode="create" teacherId={profileId} exercises={exercises} />
    </div>
  );
}
