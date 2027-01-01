import '@/app/design-tokens.css';

import { redirect } from 'next/navigation';

import { CreateStudentForm } from '@/components/users/CreateStudentForm';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';

export default async function NewStudentPage() {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/users/new');
  if (!isAdmin && !isTeacher) redirect('/dashboard/users');

  return (
    <div className={themeFontClass}>
      <CreateStudentForm canSetRate={isAdmin} />
    </div>
  );
}
