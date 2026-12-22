'use client';

import { useState } from 'react';

import { FretboardBoard } from './Fretboard.Board';
import { FretboardInfoPanel } from './Fretboard.InfoPanel';
import { FretboardMobileBar, FretboardMobileNotes } from './Fretboard.MobileBar';
import { FretboardPresets } from './presets/Fretboard.Presets';
import { PlayButton } from './Fretboard.Playback';
import { KeyGrid } from './Fretboard.Selectors';
import { FretboardSettingsSheet } from './Fretboard.Sheet';
import type { FretboardExplorerApi } from './useFretboardExplorer';

/**
 * Phone layout (< 768 px): title bar, the neck, the active notes, the key grid
 * and Play. Everything else sits in the settings sheet the bar opens.
 */
export const FretboardPhone = ({ fb }: { fb: FretboardExplorerApi }) => {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] text-[13px] leading-[1.4] text-[var(--ink)]">
      <FretboardMobileBar fb={fb} isOpen={isSheetOpen} onOpen={() => setIsSheetOpen(true)} />
      <div className="flex min-w-0 flex-col gap-[18px]">
        {fb.variant === 'dashboard' && <FretboardPresets fb={fb} />}
        <FretboardBoard fb={fb} />
        <FretboardMobileNotes fb={fb} />
        <KeyGrid
          fbKey={fb.key}
          setKey={fb.setKey}
          useFlats={fb.useFlats}
          setUseFlats={fb.setUseFlats}
          keyName={fb.keyName}
        />
        <PlayButton
          playing={fb.playback.playing}
          onToggle={fb.playback.togglePlay}
          disabled={fb.mode === 'off' || fb.activeNotes.length === 0}
        />
        <FretboardInfoPanel fb={fb} />
      </div>
      <FretboardSettingsSheet fb={fb} open={isSheetOpen} onOpenChange={setIsSheetOpen} />
    </div>
  );
};
