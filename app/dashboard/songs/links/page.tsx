import '@/app/design-tokens.css';

import { Fraunces, Geist, Geist_Mono } from 'next/font/google';
import { redirect } from 'next/navigation';

import { getSongsMissingLink } from '@/app/actions/song-links';
import {
  SongLinkFeedbackBar,
  SongLinkFeedbackProvider,
} from '@/components/songs/links/SongLinkFeedback';
import { SONG_LINKS_PAGE_SIZE, SongLinkPager } from '@/components/songs/links/SongLinkPager';
import { SongLinkHeader } from '@/components/songs/links/SongLinkHeader';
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
export default async function SongLinksPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/songs/links');
  if (!isAdmin && !isTeacher) redirect('/dashboard/songs');

  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 1 ? requested : 1;
  const { songs, total, error } = await getSongsMissingLink({
    limit: SONG_LINKS_PAGE_SIZE,
    offset: (page - 1) * SONG_LINKS_PAGE_SIZE,
  });

  return (
    <div className={`theme-strummy ${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8">
        <SongLinkFeedbackProvider>
          <div className="mx-auto max-w-4xl space-y-6">
            <SongLinkHeader total={error ? null : total} />

            <SongLinkFeedbackBar />

            {error ? (
              <SongLinkLoadError />
            ) : total === 0 ? (
              <SongLinkAllLinked />
            ) : (
              <>
                <ul className="space-y-3">
                  {songs.map((song) => (
                    <SongLinkRow key={song.id} song={song} />
                  ))}
                </ul>
                <SongLinkPager page={page} total={total} />
              </>
            )}
          </div>
        </SongLinkFeedbackProvider>
      </div>
    </div>
  );
}
