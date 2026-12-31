import '@/app/design-tokens.css';

import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';

import { FOR_TEACHERS_DEMO_OFFERED, ForTeachersPage } from '@/components/for-teachers';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { isAppLocale } from '@/i18n/locales';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { siteUrl } from '@/lib/site';

const CANONICAL = siteUrl('/for-teachers');

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations('ForTeachers.meta'), getLocale()]);
  const title = t('title');
  const description = t('description');

  return {
    title,
    description,
    alternates: { canonical: CANONICAL },
    openGraph: {
      type: 'website',
      url: CANONICAL,
      siteName: 'Strummy',
      locale,
      title,
      description,
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const [{ user }, { lang }] = await Promise.all([getUserWithRolesSSR(), searchParams]);

  return (
    <div className={`${themeFontClass} min-h-screen bg-[var(--ivory)] text-[var(--ink)]`}>
      {/* `proxy.ts` already renders `?lang=` on the first paint. It also wins over
          the cookie, so the language switch could not change anything there. */}
      <ForTeachersPage
        isSignedIn={!!user}
        showLanguage={!isAppLocale(lang)}
        isDemoOffered={FOR_TEACHERS_DEMO_OFFERED}
      />
    </div>
  );
}
