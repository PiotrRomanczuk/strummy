'use client';

import { useMediaQuery } from '@/hooks/useMediaQuery';

import { FretboardBoard } from './Fretboard.Board';
import { FretboardControls } from './Fretboard.Controls';
import { FretboardHeader } from './Fretboard.Header';
import { FretboardInfoPanel } from './Fretboard.InfoPanel';
import { FretboardPhone } from './Fretboard.Phone';
import { useFretboardExplorer, type FretboardVariant } from './useFretboardExplorer';

/**
 * Fretboard Explorer — pick a key and a scale or chord, and its tones light up
 * across all six strings, with the CAGED shapes that hold them.
 *
 * Two columns from 861 px (controls rail | board, with a row of cards under
 * it); on a phone (< 768 px) the settings open in a sheet. The same tree serves
 * the in-app tool and the free public page; `variant` only decides where the
 * links around the board point.
 */
export const Fretboard = ({ variant = 'dashboard' }: { variant?: FretboardVariant }) => {
  const fb = useFretboardExplorer(variant);
  const isPhone = useMediaQuery('(max-width: 767px)');

  if (isPhone) return <FretboardPhone fb={fb} />;

  return (
    <div className="ui-fret-page min-h-full bg-[var(--ivory)] px-6 pt-7 pb-16 text-[13px] leading-[1.4] text-[var(--ink)]">
      <div className="mx-auto max-w-[1440px]">
        <div className="ui-fret-layout">
          <FretboardControls fb={fb} />

          <div className="flex min-w-0 flex-col gap-[18px]">
            <FretboardHeader fb={fb} />
            <FretboardBoard fb={fb} />
          </div>

          <FretboardInfoPanel fb={fb} />
        </div>
      </div>
    </div>
  );
};
