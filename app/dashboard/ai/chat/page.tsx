import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { AIAssistant } from '@/components/ai/chat';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

export async function generateMetadata() {
  const t = await getTranslations('AI');
  return { title: t('pageChatTitle') };
}

export default async function AIChatPage() {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) {
    redirect('/sign-in?redirect=/dashboard/ai/chat');
  }
  if (!isAdmin && !isTeacher) {
    redirect('/dashboard');
  }

  return (
    <div className="h-[calc(100svh-56px)] p-3 md:p-6">
      <AIAssistant />
    </div>
  );
}
