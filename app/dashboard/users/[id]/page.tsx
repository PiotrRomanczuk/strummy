import '@/app/design-tokens.css';

import { notFound, redirect } from 'next/navigation';

import { StudentDetail } from '@/components/users/student-detail/StudentDetail';
import { isModuleEnabled } from '@/lib/config/modules';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getStudentFeatures } from '@/lib/services/student-feature-access';
import { getStudentBilling } from '@/lib/services/billing/student-billing-queries';
import { getStudentParent } from '@/lib/services/student-parent-queries';
import { canEditStudent } from '@/lib/services/teacher-student-edit';
import {
  getStudentCompletedLessonCount,
  getStudentPreferences,
  getStudentProfile,
  getStudentRecentLessons,
  getStudentRepertoire,
} from '@/lib/services/student-detail-queries';
import {
  getStudentNextLesson,
  getStudentPracticeHistory,
  getStudentPracticeSessions,
} from '@/lib/services/student-health-queries';
import { getSkills, getStudentSkills } from '@/app/actions/student-skills';
import { createClient } from '@/lib/supabase/server';
import { hasActiveTeacherStudentLink } from '@/lib/services/teacher-students';
import { getStudentCollaborations } from '@/lib/services/teacher-student-assign';
import { studentCardAccess } from '@/lib/access/student-card-access';
import { getStudentPrivateNote } from '@/lib/services/student-private-note-queries';
import { themeFontClass } from '@/components/shared/fonts.constants';

type PageProps = { params: Promise<{ id: string }> };

export default async function StudentDetailPage({ params }: PageProps) {
  const { id } = await params;
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect(`/sign-in?redirect=/dashboard/users/${id}`);
  }
  const access = await studentCardAccess(
    await createClient(),
    { profileId, isAdmin, isTeacher },
    id
  );
  if (access === 'redirect') redirect('/dashboard');
  if (access === 'not-found') notFound();

  const profile = await getStudentProfile(id);
  if (!profile) {
    notFound();
  }

  const [
    repertoire,
    lessons,
    preferences,
    practiceHistory,
    practiceSessions,
    nextLesson,
    studentSkills,
    availableSkills,
    lessonsCompleted,
    enabledFeatures,
    billing,
    parent,
    canEditProfile,
    canEndCollaboration,
    privateNote,
    collaborations,
  ] = await Promise.all([
    getStudentRepertoire(id),
    getStudentRecentLessons(id),
    getStudentPreferences(id),
    getStudentPracticeHistory(id, 14),
    getStudentPracticeSessions(id, 30),
    getStudentNextLesson(id),
    getStudentSkills(id),
    getSkills(),
    getStudentCompletedLessonCount(id),
    getStudentFeatures(id),
    (isAdmin || isTeacher) && isModuleEnabled('billing') ? getStudentBilling(id, profileId) : null,
    isAdmin || isTeacher ? getStudentParent(id) : null,
    canEditStudent({ profileId, isAdmin, isTeacher }, id),
    // An admin assigns and ends in the admin card below; the teacher's own "End…" is for non-admins.
    isTeacher && !isAdmin
      ? createClient().then((db) => hasActiveTeacherStudentLink(db, profileId, id))
      : false,
    isAdmin || isTeacher ? getStudentPrivateNote(id) : null,
    isAdmin ? createClient().then((db) => getStudentCollaborations(db, id)) : null,
  ]);

  return (
    <div className={themeFontClass}>
      <StudentDetail
        profile={profile}
        repertoire={repertoire}
        lessons={lessons}
        preferences={preferences}
        practiceHistory={practiceHistory}
        practiceSessions={practiceSessions}
        nextLesson={nextLesson}
        canEdit={isAdmin || isTeacher}
        canEditProfile={canEditProfile}
        canSeeAccount={isAdmin}
        lessonsCompleted={lessonsCompleted}
        studentSkills={studentSkills}
        availableSkills={availableSkills}
        enabledFeatures={enabledFeatures}
        billing={billing}
        parent={parent}
        canEndCollaboration={canEndCollaboration}
        collaborations={collaborations}
        privateNote={privateNote}
      />
    </div>
  );
}
