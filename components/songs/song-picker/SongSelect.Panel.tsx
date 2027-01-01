'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import type { SongOption } from '@/lib/services/lesson-form-data';

import { SongPickerList } from './SongPicker.List';
import { SongPickerSearch } from './SongPicker.Search';
import { SongSelectLevelFilter } from './SongSelect.LevelFilter';
import { SELECT_KIND_KEYS, type SongSelectKind } from './song-select.constants';
import { useSongSelectPanel } from './useSongSelectPanel';

type Props = {
  songs: SongOption[];
  value: string;
  onChange: (id: string) => void;
  clearLabel?: string;
  hasLevelFilter?: boolean;
  kind?: SongSelectKind;
  onDone: () => void;
};

/** Search box + listbox inside the popover. Mounted only while open, so the
 * query and the level start empty every time. */
export const SongSelectPanel = (props: Props) => {
  const { songs, value, onChange, clearLabel, hasLevelFilter, kind = 'song', onDone } = props;
  const t = useTranslations('Songs');
  const reactId = useId();
  const listId = `${reactId}-list`;
  const keys = SELECT_KIND_KEYS[kind];
  const { picker, visible, level, levels, changeLevel } = useSongSelectPanel(props);
  const active = picker.filtered[picker.activeIndex];

  return (
    <div className="flex flex-col gap-2">
      <SongPickerSearch
        value={picker.query}
        listId={listId}
        hintId={`${reactId}-hint`}
        activeOptionId={active ? `${reactId}-opt-${picker.activeIndex}` : undefined}
        placeholder={t(keys.placeholder, { count: visible.length })}
        onChange={picker.updateQuery}
        onKeyDown={picker.handleKeyDown}
      />
      {/* After the search box, so opening the popover focuses the box. */}
      {hasLevelFilter && levels.length > 0 && (
        <SongSelectLevelFilter levels={levels} value={level} onChange={changeLevel} />
      )}
      <SongPickerList
        listRef={picker.listRef}
        listId={listId}
        optionIdPrefix={`${reactId}-opt-`}
        songs={picker.filtered}
        isLibraryEmpty={songs.length === 0}
        emptyLibraryHint={t('pickerDefaultEmptyHint')}
        query={picker.query}
        selectedIds={picker.selectedSet}
        activeIndex={picker.activeIndex}
        isMultiple={false}
        labels={{ list: t(keys.list), noMatch: t(keys.noMatch, { query: picker.query }) }}
        onToggle={(index, id) => {
          picker.setActiveIndex(index);
          picker.toggle(id);
        }}
      />
      {clearLabel && value && (
        <button
          type="button"
          className="self-start text-xs text-muted-foreground underline"
          onClick={() => {
            onChange('');
            onDone();
          }}
        >
          {clearLabel}
        </button>
      )}
    </div>
  );
};
