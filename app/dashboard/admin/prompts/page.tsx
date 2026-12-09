import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getPromptTemplates } from '@/app/actions/admin/prompts';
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

  const header = (
    <header>
      <h1 className="font-serif text-[34px] font-normal leading-none tracking-[-0.02em]">
        {t('title')}
      </h1>
      <p className="mt-1.5 text-[13px] text-muted-foreground">{t('description')}</p>
    </header>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-7">
      <PromptsClient initialPrompts={prompts} header={header} />
    </div>
  );
}
