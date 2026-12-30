import '@/app/design-tokens.css';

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
import { keepLang, type RawLang } from '@/i18n/keep-lang';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { themeFontClass } from '@/components/shared/fonts.constants';

/** Staff queue: songs with no YouTube link, each resolved by pasting one or filing the entry as having no recording. */
export default async function SongLinksPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; lang?: RawLang }>;
}) {
  const { user, isAdmin, isTeacher } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/songs/links');
  if (!isAdmin && !isTeacher) redirect(keepLang('/dashboard/songs', (await searchParams).lang));

  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 1 ? requested : 1;
  const { songs, total, error } = await getSongsMissingLink({
    limit: SONG_LINKS_PAGE_SIZE,
    offset: (page - 1) * SONG_LINKS_PAGE_SIZE,
  });

  return (
    <div className={themeFontClass}>
      <div className="min-h-full bg-[var(--ivory)] px-4 pb-16 pt-7 text-[var(--ink)] sm:px-8">
        <SongLinkFeedbackProvider>
          <div className="mx-auto max-w-4xl space-y-6">
            <SongLinkHeader total={error ? null : total} isOwnOnly={!isAdmin} />

            <SongLinkFeedbackBar />

            {error ? (
              <SongLinkLoadError />
            ) : total === 0 ? (
              <SongLinkAllLinked isOwnOnly={!isAdmin} />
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
