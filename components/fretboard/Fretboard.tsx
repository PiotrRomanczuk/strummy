'use client';

import { useState } from 'react';

import { FretboardBoard } from './Fretboard.Board';
import { FretboardControls } from './Fretboard.Controls';
import { FretboardHeader } from './Fretboard.Header';
import { FretboardInfoPanel } from './Fretboard.InfoPanel';
import { FretboardMobileBar, FretboardMobileNotes } from './Fretboard.MobileBar';
import { useFretboardExplorer, type FretboardVariant } from './useFretboardExplorer';

/**
 * Fretboard Explorer — pick a key and a scale or chord, and its tones light up
 * across all six strings, with the CAGED shapes that hold them.
 *
 * Two columns from 861 px (controls rail | board, with a row of cards under
 * it); one column on phones. The same tree serves the in-app tool and the free
 * public page; `variant` only decides where the links around the board point.
 */
export const Fretboard = ({ variant = 'dashboard' }: { variant?: FretboardVariant }) => {
  const fb = useFretboardExplorer(variant);
  // Phones fold the control rail away (mobile mockup); desktop ignores this.
  const [isControlsOpen, setIsControlsOpen] = useState(false);

  return (
    <div
      className="ui-fret-page min-h-full bg-[var(--ivory)] px-6 pt-7 pb-16 text-[13px] leading-[1.4] text-[var(--ink)]"
      data-controls={isControlsOpen}
    >
      <div className="mx-auto max-w-[1440px]">
        <FretboardMobileBar
          fb={fb}
          isOpen={isControlsOpen}
          onToggle={() => setIsControlsOpen((v) => !v)}
        />
        <div className="ui-fret-layout">
          <FretboardControls fb={fb} />

          <div className="flex min-w-0 flex-col gap-[18px]">
            <FretboardHeader fb={fb} />
            <FretboardBoard fb={fb} />
            <FretboardMobileNotes fb={fb} />
          </div>

          <FretboardInfoPanel fb={fb} />
        </div>
      </div>
    </div>
  );
};
