import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { AIPageHeader } from '@/components/ai/AIPageHeader';
import { AIGenerationHistory } from '@/components/ai/AIGenerationHistory';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

export async function generateMetadata() {
  const t = await getTranslations('AI');
  return { title: t('pageHistoryTitle') };
}

export default async function Page() {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/ai/history');
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard');
  }

  const t = await getTranslations('AI');

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-7">
      <AIPageHeader title={t('pageAssistantTitle')} subtitle={t('historySubtitle')} />
      <AIGenerationHistory />
    </div>
  );
}
