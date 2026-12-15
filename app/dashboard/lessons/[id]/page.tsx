import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { notFound, redirect } from 'next/navigation';

import { LessonDetail } from '@/components/lessons/LessonDetail';
import { getSongOptions } from '@/lib/services/lesson-form-data';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { canViewLesson } from '@/lib/access/lesson-access';
import {
  getLessonAssignments,
  getLessonContinuity,
  getLessonSongHistory,
  getLessonDetail,
  getLessonHistory,
} from '@/lib/services/lesson-detail-queries';
import { getLessonTranscript } from '@/lib/services/lesson-transcript-queries';

/** Server actions on this page include the transcript draft (80–90 s on the free model). */
export const maxDuration = 300;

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

export default async function LessonDetailPage({ params }: PageProps) {
  const { id } = await params;
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect(`/sign-in?redirect=/dashboard/lessons/${id}`);
  }

  const lesson = await getLessonDetail(id);
  // RLS already hides other people's lessons; this is the second layer, so the
  // page never renders a lesson the viewer is not part of.
  if (!lesson || !canViewLesson({ profileId, isAdmin, isTeacher }, lesson)) {
    notFound();
  }

  // lesson.teacherId/studentId are profile ids. Against the auth id this was
  // always false, so the Edit affordance never rendered and lesson notes were
  // unreachable through the UI.
  const canEdit = isAdmin || (isTeacher && lesson.teacherId === profileId);
  const [assignments, continuity, history, songHistory, library, transcript] = await Promise.all([
    getLessonAssignments(id),
    getLessonContinuity(lesson.studentId, id, lesson.scheduledAt),
    canEdit ? getLessonHistory(id) : Promise.resolve([]),
    getLessonSongHistory(
      lesson.studentId,
      lesson.songs.map((s) => s.songId),
      lesson.scheduledAt
    ),
    canEdit ? getSongOptions() : Promise.resolve([]),
    // RLS already hides the row from students; skipping the query keeps the
    // student page free of a request it can never use.
    canEdit ? getLessonTranscript(id) : Promise.resolve(null),
  ]);

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <LessonDetail
        lesson={lesson}
        canEdit={canEdit}
        assignments={assignments}
        continuity={continuity}
        viewerIsStudent={lesson.studentId === profileId}
        history={history}
        songHistory={songHistory}
        library={library}
        transcript={transcript}
      />
    </div>
  );
}
