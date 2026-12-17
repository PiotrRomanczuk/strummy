import '@/app/design-tokens.css';

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { Landing } from '@/components/landing/Landing';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Landing.meta');
  return {
    title: t('title'),
    description: t('description'),
    alternates: { canonical: 'https://strummy.online/' },
  };
}

export default async function Home() {
  const { user } = await getUserWithRolesSSR();

  // If authenticated, go straight to the app.
  if (user) {
    redirect('/dashboard');
  }

  return (
    <div className={themeFontClass}>
      <Landing />
    </div>
  );
}
