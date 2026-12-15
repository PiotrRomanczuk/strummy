import '@/app/design-tokens.css';

import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Wordmark } from '@/components/landing/Landing.primitives';
import { Button } from '@/components/ui/button';
import { dashboardFontVariables } from '@/lib/config/dashboard-fonts';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

/** Global 404 (design 1e): a signed-out visitor is not sent to the dashboard. */
export default async function NotFound() {
  const t = await getTranslations('NotFound');
  const { user } = await getUserWithRolesSSR();

  return (
    <div
      className={`theme-strummy ${dashboardFontVariables} flex min-h-screen flex-col bg-[var(--ivory)] text-[var(--ink)]`}
    >
      <header className="flex h-16 items-center border-b border-[var(--rule)] px-6">
        <Wordmark />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <p className="m-0 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.16em] text-[var(--ink-4)]">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 mb-0 font-[family-name:var(--serif)] text-[34px] font-normal leading-tight tracking-[-0.02em]">
          {t('title')}
        </h1>
        <p className="mt-3 mb-6 max-w-md text-sm text-[var(--ink-3)]">{t('body')}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {user ? (
            <Button asChild>
              <Link href="/dashboard">{t('cta')}</Link>
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href="/">{t('homeCta')}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/sign-in">{t('signIn')}</Link>
              </Button>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
