'use client';

import { useMemo, useState } from 'react';

import { SONG_LEVELS } from '@/components/shared/level-label.helpers';
import type { SongOption } from '@/lib/services/lesson-form-data';

import { ALL_LEVELS } from './SongSelect.LevelFilter';

/** Known levels first (easiest to hardest), stray free-text values after them. */
const levelRank = (level: string): number => {
  const rank = (SONG_LEVELS as readonly string[]).indexOf(level);
  return rank === -1 ? SONG_LEVELS.length : rank;
};

/** The level choice of <SongSelect /> and the songs it leaves. */
export const useSongLevelFilter = (songs: SongOption[]) => {
  const [level, setLevel] = useState(ALL_LEVELS);
  const levels = useMemo(
    () =>
      Array.from(
        new Set(songs.map((song) => song.level).filter((l): l is string => Boolean(l)))
      ).sort((a, b) => levelRank(a) - levelRank(b)),
    [songs]
  );
  const visible = useMemo(
    () => (level === ALL_LEVELS ? songs : songs.filter((song) => song.level === level)),
    [songs, level]
  );

  return { level, setLevel, levels, visible };
};
