import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { getSongRequests } from '@/app/actions/song-requests';
import { SongRequestList } from '@/components/songs/requests/SongRequestList';
import { SongRequestLoadError } from '@/components/songs/requests/SongRequestStates';
import { keepLang, type RawLang } from '@/i18n/keep-lang';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

/** Staff queue of the students' requests for songs that are not in the library yet. */
export default async function SongRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: RawLang }>;
}) {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/songs/requests');
  if (!isAdmin && !isTeacher) redirect(keepLang('/dashboard/songs', (await searchParams).lang));

  const t = await getTranslations('Songs');
  const { requests, error } = await getSongRequests('pending');

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8">
      <header>
        <Link
          href="/dashboard/songs"
          aria-label={t('songRequests.backLabel')}
          className="ui-tap -ml-1 inline-flex items-center gap-1.5 rounded-md px-1 text-[13px] text-[var(--ink-3)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {t('songRequests.back')}
        </Link>
        <h1 className="mt-1 font-[family-name:var(--serif)] text-[34px] italic leading-tight tracking-[-0.02em]">
          {t('songRequests.title')}
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--ink-3)]">
          {t('songRequests.intro')}
          {!error && requests.length > 0 && (
            <span className="ml-1 font-[family-name:var(--mono)] text-[var(--ink-2)]">
              {t('songRequests.count', { count: requests.length })}
            </span>
          )}
        </p>
      </header>

      {error ? <SongRequestLoadError /> : <SongRequestList requests={requests} />}
    </div>
  );
}
