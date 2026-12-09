import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { getSongsMissingLink } from '@/app/actions/song-links';
import {
  SongLinkFeedbackBar,
  SongLinkFeedbackProvider,
} from '@/components/songs/links/SongLinkFeedback';
import { SongLinkRow } from '@/components/songs/links/SongLinkRow';
import { SongLinkAllLinked, SongLinkLoadError } from '@/components/songs/links/SongLinkStates';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['400', '500', '600'],
  display: 'swap',
});
const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  display: 'swap',
});

/** Staff queue: songs with no YouTube link, each resolved by pasting one or filing the entry as having no recording. */
export default async function SongLinksPage() {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/songs/links');
  if (!isAdmin && !isTeacher) redirect('/dashboard/songs');

  const t = await getTranslations('Songs');
  const { songs, error } = await getSongsMissingLink();

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8">
        <SongLinkFeedbackProvider>
          <div className="mx-auto max-w-4xl space-y-6">
            <header>
              <Link
                href="/dashboard/songs"
                className="ui-tap -ml-1 inline-flex items-center gap-1.5 rounded-md px-1 text-[13px] text-[var(--ink-3)] hover:text-[var(--ink)]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t('songLinks.back')}
              </Link>
              <h1 className="mt-1 font-[family-name:var(--serif)] text-[34px] italic leading-tight tracking-[-0.02em]">
                {t('linksTitle')}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[13px] text-[var(--ink-3)]">
                {t('linksIntro')}
                {!error && songs.length > 0 && (
                  <span className="ml-1 font-[family-name:var(--mono)] text-[var(--ink-2)]">
                    {t('linksCount', { count: songs.length })}
                  </span>
                )}
              </p>
            </header>

            <SongLinkFeedbackBar />

            {error ? (
              <SongLinkLoadError />
            ) : songs.length === 0 ? (
              <SongLinkAllLinked />
            ) : (
              <ul className="space-y-3">
                {songs.map((song) => (
                  <SongLinkRow key={song.id} song={song} />
                ))}
              </ul>
            )}
          </div>
        </SongLinkFeedbackProvider>
      </div>
    </div>
  );
}
