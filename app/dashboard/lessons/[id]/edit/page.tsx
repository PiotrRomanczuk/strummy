import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { notFound, redirect } from 'next/navigation';

import { LessonForm } from '@/components/lessons/form/LessonForm';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { canEditLesson } from '@/lib/access/lesson-access';
import {
  getLessonForEdit,
  getSongOptions,
  getStudentOptions,
} from '@/lib/services/lesson-form-data';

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

export default async function EditLessonPage({ params }: PageProps) {
  const { id } = await params;
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect(`/sign-in?redirect=/dashboard/lessons/${id}/edit`);
  }
  if (!isAdmin && !isTeacher) {
    redirect(`/dashboard/lessons/${id}`);
  }

  const lesson = await getLessonForEdit(id);
  // Any teacher passes the role check above; only the lesson's own teacher
  // (or an admin) gets the form. Not RLS alone: the second layer is here.
  if (!lesson || !canEditLesson({ profileId, isAdmin, isTeacher }, lesson)) {
    notFound();
  }

  const [students, songs] = await Promise.all([
    getStudentOptions(profileId, isAdmin),
    getSongOptions(),
  ]);

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <LessonForm
        mode="edit"
        students={students}
        songs={songs}
        initial={{
          lessonId: lesson.id,
          studentId: lesson.studentId,
          title: lesson.title,
          notes: lesson.notes,
          scheduledAt: lesson.scheduledAt,
          status: lesson.status,
          durationMinutes: lesson.durationMinutes,
          format: lesson.format,
          songIds: lesson.songIds,
        }}
      />
    </div>
  );
}
