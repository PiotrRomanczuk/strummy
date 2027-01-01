'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { SongOption } from '@/lib/services/lesson-form-data';

import type { SongSelectKind } from './song-select.constants';
import { SongSelectPanel } from './SongSelect.Panel';

type Props = {
  songs: SongOption[];
  /** Selected song id, or '' for none. */
  value: string;
  onChange: (id: string) => void;
  /** What the trigger button shows (selected song, placeholder, "+ Add song"…). */
  children: ReactNode;
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Label of the "no song" row; omit when a song is mandatory. */
  clearLabel?: string;
  /** Adds level pills above the list, narrowing it before the search. */
  hasLevelFilter?: boolean;
  /** What the list holds; picks the wording of the panel. */
  kind?: SongSelectKind;
};

/**
 * Searchable single-song select: the trigger button is whatever the caller
 * renders, the popover holds the same search + list the multi-select picker
 * uses. Replaces native `<select>`s with several hundred options and no search.
 */
export const SongSelect = ({
  songs,
  value,
  onChange,
  children,
  id,
  ariaLabel,
  disabled,
  className,
  style,
  clearLabel,
  hasLevelFilter,
  kind,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          disabled={disabled}
          className={className}
          style={style}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(92vw,26rem)] p-2">
        <SongSelectPanel
          songs={songs}
          value={value}
          onChange={onChange}
          clearLabel={clearLabel}
          hasLevelFilter={hasLevelFilter}
          kind={kind}
          onDone={() => setIsOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
};
