import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { SongImportForm } from '@/components/users/student-import/SongImportForm';
import { canReadStudent } from '@/lib/access/student-card-access';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getStudentProfile } from '@/lib/services/student-detail-queries';
import { createClient } from '@/lib/supabase/server';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});
const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  display: 'swap',
});

type PageProps = { params: Promise<{ id: string }> };

export default async function SongImportPage({ params }: PageProps) {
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
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <SongImportForm studentId={id} studentName={studentName} />
    </div>
  );
}
