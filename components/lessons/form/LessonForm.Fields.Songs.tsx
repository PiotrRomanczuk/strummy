'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { SongOption } from '@/lib/services/lesson-form-data';
import { HINT, INPUT } from './lesson-form.styles';

type Props = {
  songs: SongOption[];
  songIds: string[];
  onSongIds: (v: string[]) => void;
};

/** The grid shows this many cards; past it, the filter box narrows the library. */
const GRID_LIMIT = 10;

/** Section III — Claude Design "Songs to cover": two-column checkbox cards. */
export const LessonFormFieldsSongs = ({ songs, songIds, onSongIds }: Props) => {
  const t = useTranslations('Lessons');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const toggle = (id: string) =>
    onSongIds(songIds.includes(id) ? songIds.filter((x) => x !== id) : [...songIds, id]);

  const selected = songs.filter((song) => songIds.includes(song.id));
  const rest = songs
    .filter((song) => !songIds.includes(song.id))
    .filter((song) => !q || `${song.title} ${song.author ?? ''}`.toLowerCase().includes(q));
  const visible = [...selected, ...rest].slice(0, Math.max(GRID_LIMIT, selected.length));

  if (songs.length === 0) {
    return (
      <div className="flex flex-col items-start gap-2" data-testid="lesson-songs-empty">
        <p className={cn(HINT, 'm-0')}>{t('emptyLibraryHint')}</p>
        <Link
          href="/dashboard/songs/new"
          className="inline-flex items-center rounded-lg border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3 py-1.5 text-xs font-medium text-[var(--gold-2)] no-underline max-md:min-h-11"
        >
          {t('emptyLibraryLink')}
        </Link>
      </div>
    );
  }

  return (
    <>
      {songs.length > GRID_LIMIT && (
        <input
          id="lesson-songs"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchSongsPlaceholder', { count: songs.length })}
          aria-label={t('searchSongsPlaceholder', { count: songs.length })}
          className={cn(INPUT, 'mb-2.5')}
        />
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map((song) => {
          const isOn = songIds.includes(song.id);
          return (
            <button
              key={song.id}
              type="button"
              role="checkbox"
              data-testid="lesson-song-card"
              aria-checked={isOn}
              onClick={() => toggle(song.id)}
              className={cn(
                'flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-[var(--ink)] max-md:min-h-11',
                isOn
                  ? 'border-[var(--gold-2)] bg-[var(--gold-tint)]'
                  : 'border-[var(--rule)] bg-[var(--card)]'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid size-4 flex-none place-items-center rounded-[4px]',
                  isOn ? 'bg-[var(--gold-2)]' : 'border border-[var(--rule)]'
                )}
              >
                {isOn && <Check size={10} strokeWidth={2.4} className="text-[var(--on-accent)]" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-[family-name:var(--serif)] text-[13px] font-medium italic">
                  {song.title}
                </span>
                <span className="block truncate text-[11px] text-[var(--ink-4)]">
                  {[song.author, song.musicalKey].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
};
