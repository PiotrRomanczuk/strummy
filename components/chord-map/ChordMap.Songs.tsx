'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import type { ChordMapSong } from '@/lib/services/chord-map';

type Props = { title: string; songs: ChordMapSong[]; emptyText: string; className?: string };

/** Songs shown before "show all"; a long list buries the ranking beside it. */
export const SONGS_SHOWN = 8;

/** The songs behind the current answer: playable today, or opened by one shape. */
export function ChordMapSongs({ title, songs, emptyText, className }: Props) {
  const t = useTranslations('ChordMap');
  const [isExpanded, setIsExpanded] = useState(false);
  const shown = isExpanded ? songs : songs.slice(0, SONGS_SHOWN);

  return (
    <Card className={`gap-0 py-0 ${className ?? ''}`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--rule)] px-4 py-3 sm:px-5">
        <h3 className="m-0 text-sm font-semibold">{title}</h3>
        <span className="font-[family-name:var(--mono)] text-xs tabular-nums text-[var(--ink-4)]">
          {songs.length}
        </span>
      </div>
      {songs.length === 0 ? (
        <p className="px-4 py-4 text-sm text-[var(--ink-3)] sm:px-5">{emptyText}</p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((song) => (
            <li key={song.id} className="border-b border-[var(--rule)] last:border-b-0">
              <Link
                href={`/dashboard/songs/${song.id}`}
                className="flex flex-col gap-0.5 px-4 py-2.5 hover:bg-[var(--rule-2)] focus-visible:outline-2 focus-visible:outline-[var(--gold)] sm:px-5"
              >
                <span className="truncate font-[family-name:var(--serif)] text-base font-medium">
                  {song.title}
                </span>
                {song.author && (
                  <span className="truncate text-xs text-[var(--ink-3)]">{song.author}</span>
                )}
                <span className="font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
                  {song.shapes.join('  ')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {songs.length > SONGS_SHOWN && !isExpanded && (
        <button
          type="button"
          onClick={() => setIsExpanded(true)}
          className="self-start rounded-md px-4 py-3 text-xs font-medium text-[var(--gold-2)] hover:underline focus-visible:outline-2 focus-visible:outline-[var(--gold)] sm:px-5"
        >
          {t('showAll', { count: songs.length })}
        </button>
      )}
    </Card>
  );
}
