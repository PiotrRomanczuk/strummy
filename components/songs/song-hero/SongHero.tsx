import Image from 'next/image';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { SHOW_SONG_EXTRAS } from '@/lib/config/features';
import type { Song } from '@/components/songs/types';

import { levelLabel } from '../song-format.helpers';
import { SongHeroCardLink } from './SongHero.CardLink';
import { SongHeroCopyButton } from './SongHero.CopyButton';
import { SongHeroEditLink } from './SongHero.EditLink';
import { SongHeroFact } from './SongHero.Fact';
import { SongHeroHeaderActions } from './SongHero.HeaderActions';
import { SongHeroSuggestedLevel } from './SongHero.SuggestedLevel';
import { SongHeroTiming } from './SongHero.Timing';
import { SongHeroWantToLearn } from './SongHero.WantToLearn';
import type { WantToLearnState } from '../WantToLearnButton';

type Props = {
  song: Song;
  /** The teacher who added the song, or an admin. */
  canEdit?: boolean;
  /** Staff: someone else's song is changed in a copy of one's own. */
  canCopy?: boolean;
  /** Staff, or a student with the song in their repertoire: the song card (SNG-17) is theirs to open. */
  canOpenCard?: boolean;
  /** How many students have the song in their repertoire; the delete dialog says so. */
  studentCount?: number;
  /** A student who may pick songs: where the song stands in their repertoire. Omitted for everyone else. */
  wantToLearn?: WantToLearnState;
  /** Admin only: setSongOfTheWeek and its RLS refuse teachers. */
  canSetSongOfTheWeek?: boolean;
};

/**
 * The song's header (design v2 1a): back link, cover, eyebrow, title, author, a row of facts and the role's
 * actions — "Edit" and the song card, with the rare ones (duplicate, song of the week, delete) in "More".
 */
export const SongHero = async ({
  song,
  canEdit = false,
  canCopy = false,
  canOpenCard = canEdit,
  studentCount,
  wantToLearn,
  canSetSongOfTheWeek = false,
}: Props) => {
  const t = await getTranslations('Songs');
  const d = await getTranslations('Songs.detailPage');
  const title = song.title || t('untitledFallback');
  const subtitle = [song.author, song.category].filter(Boolean).join(' · ');
  const isPickable = wantToLearn?.kind === 'absent';
  const hasMainAction = canEdit || canCopy || isPickable || canOpenCard;

  return (
    <header className="px-4 pt-4 md:px-8 md:pt-6">
      <Link
        href="/dashboard/songs"
        aria-label={d('backAria')}
        className="inline-flex items-center text-[13px] text-[var(--gold-2)] hover:underline max-md:min-h-11"
      >
        ← {t('formCrumb')}
      </Link>
      <div className="mt-3 grid grid-cols-[100px_1fr] items-end gap-4 md:grid-cols-[160px_1fr] md:gap-6">
        <div className="relative size-[100px] overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[repeating-linear-gradient(135deg,var(--rule-2)_0_7px,var(--paper)_7px_14px)] md:size-40">
          {song.cover_image_url && (
            <Image
              src={song.cover_image_url}
              alt={d('coverAlt', { title })}
              fill
              sizes="160px"
              className="object-cover"
              priority
            />
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-x-2 font-mono text-[11px] uppercase tracking-[.14em] text-[var(--ink-4)]">
            <span className="text-[var(--gold-2)]">{t('heroEyebrow')}</span>
            {song.level && (
              <>
                <span>·</span>
                <span>{levelLabel(song.level, t)}</span>
              </>
            )}
            {SHOW_SONG_EXTRAS && !song.level && canEdit && (
              <SongHeroSuggestedLevel songId={song.id} />
            )}
            {song.release_year != null && (
              <>
                <span>·</span>
                <span>{song.release_year}</span>
              </>
            )}
          </div>
          <h1 className="m-0 font-serif text-[32px] font-normal italic leading-[1.05] tracking-[-0.02em] [overflow-wrap:anywhere] md:text-[44px]">
            {title}
          </h1>
          {subtitle && <p className="mt-1.5 text-[15px] text-[var(--ink-3)]">{subtitle}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        {song.key && <SongHeroFact label={t('metaKey')}>{song.key}</SongHeroFact>}
        {song.capo_fret != null && song.capo_fret > 0 && (
          <SongHeroFact label={t('metaCapo')}>
            {t('capoFret', { fret: song.capo_fret })}
          </SongHeroFact>
        )}
        <SongHeroTiming song={song} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {/* The main action: on a phone it sticks to the bottom of the screen, just above the
            dashboard's bottom bar (4rem, MobileNav); SongDetail pads the page so the last card
            clears it. No action, no bar: it would be an empty strip. */}
        {hasMainAction && (
          <div className="flex items-center gap-2 max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:border-t max-md:border-[var(--rule)] max-md:bg-[var(--paper)] max-md:p-3 max-md:[&>*]:flex-1">
            {canEdit ? (
              <SongHeroEditLink songId={song.id} />
            ) : canCopy ? (
              <SongHeroCopyButton songId={song.id} />
            ) : wantToLearn && isPickable ? (
              <SongHeroWantToLearn songId={song.id} state={wantToLearn} />
            ) : (
              <SongHeroCardLink songId={song.id} isPrimary />
            )}
          </div>
        )}
        {(canEdit || canCopy) && canOpenCard && <SongHeroCardLink songId={song.id} />}
        {canEdit && (
          <SongHeroHeaderActions
            songId={song.id}
            songTitle={title}
            studentCount={studentCount}
            canSetSongOfTheWeek={canSetSongOfTheWeek}
          />
        )}
        {wantToLearn && wantToLearn.kind !== 'absent' && (
          <SongHeroWantToLearn songId={song.id} state={wantToLearn} />
        )}
      </div>
      {canCopy && !canEdit && (
        <p className="mt-2 mb-0 text-[13px] text-[var(--ink-3)]">{d('sharedHint')}</p>
      )}
    </header>
  );
};
