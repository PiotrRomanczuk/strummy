import type { Song } from '@/components/songs/types';

import { AlbumThumb } from './AlbumThumb';
import { levelLabel, msToClock } from './song-format.helpers';

const TAG =
  'rounded-full border border-[var(--rule)] bg-[var(--paper)] px-[9px] py-1 font-[family-name:var(--mono)] text-[11px] tracking-[.08em] text-[var(--ink-3)] uppercase';

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg border border-[var(--rule)] bg-[var(--card)] px-1.5 py-2 text-center">
    <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.12em] text-[var(--ink-4)] uppercase">
      {label}
    </div>
    <div className="mt-0.5 font-[family-name:var(--mono)] text-[13px] font-medium">{value}</div>
  </div>
);

type Props = {
  song: Song;
  title: string;
  t: (key: string, values?: Record<string, string | number>) => string;
};

/** Cover art, title/author, key meta grid, and level/category/strum tags. */
export const SongsListPanelHero = ({ song, title, t }: Props) => {
  const tags = [song.category, song.strumming_pattern].filter(Boolean) as string[];

  return (
    <>
      <div className="mb-4">
        {/* The one cover worth blocking on: it is this view's focal image and
            there is exactly one of it, so eager keeps it off the LCP critical
            path's slow lane. The list's row thumbs stay lazy — see AlbumThumb. */}
        <AlbumThumb
          songId={song.id}
          coverImageUrl={song.cover_image_url}
          size={280}
          radius={10}
          eager
        />
      </div>

      <div className="mb-1 font-[family-name:var(--mono)] text-[11px] tracking-[.14em] text-[var(--gold-2)] uppercase">
        {[song.category, song.release_year].filter(Boolean).join(' · ') || t('heroEyebrow')}
      </div>
      <div className="font-[family-name:var(--serif)] text-2xl leading-[1.15] font-medium tracking-[-0.02em] italic">
        {title}
      </div>
      {song.author && (
        <div className="mt-1 font-[family-name:var(--serif)] text-[15px] text-[var(--ink-3)]">
          {song.author}
        </div>
      )}

      <div className="my-4 grid grid-cols-4 gap-2">
        <Stat label={t('metaKey')} value={song.key || '—'} />
        <Stat
          label={t('metaCapo')}
          value={song.capo_fret ? t('capoFret', { fret: song.capo_fret }) : '—'}
        />
        <Stat
          label={t('metaTempo')}
          value={song.tempo ? t('tempoBpm', { tempo: song.tempo }) : '—'}
        />
        <Stat label={t('metaLength')} value={msToClock(song.duration_ms) || '—'} />
      </div>

      {(song.level || tags.length > 0) && (
        <div className="mb-[18px] flex flex-wrap gap-1.5">
          {song.level && (
            <span className={`${TAG} text-[var(--ink-2)]`}>{levelLabel(song.level, t)}</span>
          )}
          {tags.map((tag) => (
            <span key={tag} className={TAG}>
              {tag}
            </span>
          ))}
        </div>
      )}
    </>
  );
};
