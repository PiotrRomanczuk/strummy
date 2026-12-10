import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getPromptTemplates } from '@/app/actions/admin/prompts';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { PromptsClient } from './PromptsClient';

export async function generateMetadata() {
  const t = await getTranslations('AdminPrompts');
  return { title: t('title') };
}

export default async function PromptsPage() {
  const { user, isAdmin } = await getUserWithRolesSSR();

  if (!user) redirect('/sign-in?redirect=/dashboard/admin/prompts');
  if (!isAdmin) redirect('/dashboard');

  const [t, prompts] = await Promise.all([getTranslations('AdminPrompts'), getPromptTemplates()]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-7">
      <div className="mb-6">
        <ListPageHeader title={t('title')} subtitle={t('description')} />
      </div>
      <PromptsClient initialPrompts={prompts} />
    </div>
  );
}
