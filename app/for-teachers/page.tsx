import '@/app/design-tokens.css';

import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';

import { FOR_TEACHERS_DEMO_OFFERED, ForTeachersPage } from '@/components/for-teachers';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { isAppLocale } from '@/i18n/locales';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { siteUrl } from '@/lib/site';

const CANONICAL = siteUrl('/for-teachers');

type PageProps = { searchParams: Promise<{ lang?: string }> };

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const [t, locale, { lang }] = await Promise.all([
    getTranslations('ForTeachers.meta'),
    getLocale(),
    searchParams,
  ]);
  const title = t('title');
  const description = t('description');

  return {
    title,
    description,
    alternates: { canonical: CANONICAL },
    openGraph: {
      type: 'website',
      // A preview crawler may re-read the page from here without the sender's
      // Accept-Language, so a chosen language stays in this address.
      url: isAppLocale(lang) ? `${CANONICAL}?lang=${lang}` : CANONICAL,
      siteName: 'Strummy',
      locale,
      title,
      description,
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Page({ searchParams }: PageProps) {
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
