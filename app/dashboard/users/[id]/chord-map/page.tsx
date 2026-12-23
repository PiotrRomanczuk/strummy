import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';

import { ChordMap } from '@/components/chord-map';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { canReadStudent } from '@/lib/access/student-card-access';
import { isModuleEnabled } from '@/lib/config/modules';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getChordMapCatalogue, getKnownShapes } from '@/lib/services/chord-map-queries';
import { getStudentProfile } from '@/lib/services/student-detail-queries';
import { createClient } from '@/lib/supabase/server';

type PageProps = { params: Promise<{ id: string }> };

/**
 * One student's chord map, for their teacher: what the student plays today and
 * which shape to teach next. Shown whether or not the student sees it yet.
 * Only the student's own teacher (or an admin); any other id is a 404.
 */
export default async function StudentChordMapPage({ params }: PageProps) {
  // The page lives under the student, but the work belongs to another module.
  if (!isModuleEnabled('skills')) notFound();
  const { id } = await params;
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();

  if (!user) redirect(`/sign-in?redirect=/dashboard/users/${id}/chord-map`);
  if (!isAdmin && !isTeacher) redirect('/dashboard/chord-map');
  // Another teacher's student looks like a missing one: an explicit check, not
  // RLS alone (#2085) — the profile row is readable to every teacher.
  const viewer = { profileId, isAdmin, isTeacher };
  if (!(await canReadStudent(await createClient(), viewer, id))) notFound();

  const profile = await getStudentProfile(id);
  if (!profile) notFound();

  const [songs, known] = await Promise.all([getChordMapCatalogue(), getKnownShapes(id)]);

  return (
    <div className={`${themeFontClass} min-h-full bg-[var(--ivory)]`}>
      <ChordMap
        songs={songs}
        knownShapes={known.shapes}
        knownSongCount={known.songCount}
        studentName={profile.fullName ?? profile.email ?? id}
        studentId={id}
      />
    </div>
  );
}
