import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { SongImportForm } from '@/components/users/student-import/SongImportForm';
import { canReadStudent } from '@/lib/access/student-card-access';
import { isModuleEnabled } from '@/lib/config/modules';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getStudentProfile } from '@/lib/services/student-detail-queries';
import { createClient } from '@/lib/supabase/server';
import { themeFontClass } from '@/components/shared/fonts.constants';

type PageProps = { params: Promise<{ id: string }> };

export default async function SongImportPage({ params }: PageProps) {
  // The page lives under the student, but the work belongs to another module.
  if (!isModuleEnabled('songs')) notFound();
  const { id } = await params;
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();

  if (!user) redirect(`/sign-in?redirect=/dashboard/users/${id}/import`);
  if (!isAdmin && !isTeacher) redirect(`/dashboard/users/${id}`);
  // Another teacher's student looks like a missing one: an explicit check, not
  // RLS alone (#2085) — the profile row is readable to every teacher.
  const viewer = { profileId, isAdmin, isTeacher };
  if (!(await canReadStudent(await createClient(), viewer, id))) notFound();

  const profile = await getStudentProfile(id);
  if (!profile) notFound();

  const studentName =
    profile.fullName ?? profile.email ?? (await getTranslations('SongImport'))('fallbackName');

  return (
    <div className={themeFontClass}>
      <SongImportForm studentId={id} studentName={studentName} />
    </div>
  );
}
