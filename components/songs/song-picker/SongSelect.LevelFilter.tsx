'use client';

import { useTranslations } from 'next-intl';

import { levelLabel } from '@/components/songs/song-format.helpers';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

/** Radix cannot use an empty string as an item value, so "all levels" gets a token. */
export const ALL_LEVELS = 'all';

type Props = {
  /** Levels that occur in the library, in display order. */
  levels: string[];
  value: string;
  onChange: (level: string) => void;
};

/** Level pills above the list of <SongSelect hasLevelFilter />. */
export const SongSelectLevelFilter = ({ levels, value, onChange }: Props) => {
  const t = useTranslations('Songs');
  return (
    <ToggleGroup
      type="single"
      variant="chip"
      aria-label={t('filterLevelLabel')}
      value={value}
      // Clicking the active pill deselects it, which means "all levels" again.
      onValueChange={(next) => onChange(next || ALL_LEVELS)}
    >
      <ToggleGroupItem value={ALL_LEVELS}>{t('pickerAllLevels')}</ToggleGroupItem>
      {levels.map((level) => (
        <ToggleGroupItem key={level} value={level}>
          {levelLabel(level, t)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
};
