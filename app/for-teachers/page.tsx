import '@/app/design-tokens.css';

import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { TeacherLeadForm } from '@/components/for-teachers';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { PublicHeader } from '@/components/shared/PublicHeader';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('ForTeachers.meta');
  return { title: t('title'), description: t('description') };
}

export default async function ForTeachersPage() {
  const [t, { user }] = await Promise.all([getTranslations('ForTeachers'), getUserWithRolesSSR()]);

  return (
    <div className={`${themeFontClass} min-h-screen bg-[var(--paper)] text-[var(--ink)]`}>
      <PublicHeader isSignedIn={!!user} />

      <div className="mx-auto grid max-w-[1180px] items-start gap-6 px-4 pt-6 pb-8 lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-14 lg:px-16 lg:py-14">
        <div>
          <p className="mb-3 font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.14em] text-[var(--gold-2)] uppercase">
            {t('hero.eyebrow')}
          </p>
          <h1 className="m-0 font-[family-name:var(--serif)] text-[30px] leading-[1.04] font-normal tracking-[-0.03em] lg:text-[44px]">
            {t('hero.headline')}
          </h1>
          <p className="mt-[18px] max-w-[520px] text-[15px] leading-relaxed text-[var(--ink-3)] lg:text-[17px]">
            {t('hero.lede')}
          </p>

          <div className="mt-6 max-w-[520px] rounded-xl border border-[var(--rule)] bg-[var(--card)] px-5 py-[18px]">
            <Link
              href="/sign-in?demo=true"
              data-testid="for-teachers-demo-link"
              className="inline-flex min-h-11 items-center text-[15px] font-medium text-[var(--gold-2)] no-underline hover:underline"
            >
              {t('hero.demoCta')} →
            </Link>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ink-3)]">
              {t('hero.demoNote')}
            </p>
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-4 py-5 lg:p-[26px]">
          {/* useSearchParams() reads the campaign source, so the form needs a
              boundary or the whole route opts out of static rendering. */}
          <Suspense fallback={null}>
            <TeacherLeadForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
