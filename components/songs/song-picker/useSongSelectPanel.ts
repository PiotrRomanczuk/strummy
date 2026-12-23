'use client';

import type { SongOption } from '@/lib/services/lesson-form-data';

import { useSongLevelFilter } from './useSongLevelFilter';
import { useSongPicker } from './useSongPicker';

type Args = {
  songs: SongOption[];
  value: string;
  onChange: (id: string) => void;
  clearLabel?: string;
  onDone: () => void;
};

/** Level choice plus the single-choice picker state of <SongSelect />. */
export const useSongSelectPanel = ({ songs, value, onChange, clearLabel, onDone }: Args) => {
  const { level, setLevel, levels, visible } = useSongLevelFilter(songs);
  const picker = useSongPicker({
    songs: visible,
    selectedIds: value ? [value] : [],
    // The picker toggles: picking another song yields [value, next], picking
    // the current one yields [] — both collapse to a single choice.
    onChange: (ids) => {
      const next = ids.find((id) => id !== value) ?? '';
      // Re-picking the current song only clears it where "no song" is allowed.
      if (next || clearLabel) onChange(next);
      onDone();
    },
  });

  const changeLevel = (next: string) => {
    setLevel(next);
    // A different list: put the keyboard cursor and scroll back on top.
    picker.updateQuery(picker.query);
  };

  return { picker, visible, level, levels, changeLevel };
};
