import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { AINoStudents } from '@/components/ai/AINoStudents';
import { AIPageHeader } from '@/components/ai/AIPageHeader';
import { AdminDashboardInsights } from '@/components/dashboard/admin/AdminDashboardInsights';
import { EmailDraftGenerator } from '@/components/dashboard/admin/EmailDraftGenerator';
import { StudentProgressInsights } from '@/components/dashboard/admin/StudentProgressInsights';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getPlatformPulse, getRecentUsers } from '@/lib/services/admin-dashboard-queries';
import { getStudentOptions } from '@/lib/services/lesson-form-data';

export async function generateMetadata() {
  const t = await getTranslations('AI');
  return { title: t('pageAssistantTitle') };
}

export default async function AIAssistantPage() {
  const { user, profileId, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/ai');
  }
  // AI tools here are teacher/admin authoring aids; students have no surface yet.
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard');
  }

  const t = await getTranslations('AI');
  const studentOptions = await getStudentOptions(profileId, isAdmin);
  const students = studentOptions.map((s) => ({
    id: s.id,
    full_name: s.name,
    email: s.email ?? '',
  }));

  // Platform-wide intelligence is admin-only.
  const [pulse, recentUsers] = isAdmin
    ? await Promise.all([getPlatformPulse(), getRecentUsers(10)])
    : [null, []];
  const adminStats = pulse ? { ...pulse, recentUsers } : null;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-7">
      <AIPageHeader title={t('pageAssistantTitle')} subtitle={t('pageAssistantSubtitle')} />

      {adminStats && <AdminDashboardInsights adminStats={adminStats} />}
      {students.length === 0 ? (
        <AINoStudents />
      ) : (
        <>
          <StudentProgressInsights students={students} />
          <EmailDraftGenerator students={students} />
        </>
      )}
    </div>
  );
}
