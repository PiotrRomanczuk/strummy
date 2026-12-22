'use client';

import { useCallback, useMemo, useState } from 'react';

import {
  defaultPosition,
  getActiveCAGEDShapes,
  positionNotes,
  rootToRootRun,
  scaleWindow,
  type CagedPosition,
  type NoteName,
  type PositionNote,
} from '@/lib/music-theory';

import { cellKey } from './fretboard-board.helpers';
import { DISPLAY_STRINGS, LAST_FRET } from './fretboard.constants';
import type { BoardCell, CagedSelection, FretMode } from './fretboard.helpers';

/**
 * A CAGED position as the board draws it. In scale mode the fret window is
 * the five-fret scale window, not the chord shape (see
 * lib/music-theory/positions.ts); `notes` are exactly the notes played there.
 */
export interface BoardPosition extends CagedPosition {
  notes: PositionNote[];
}

export interface FretboardPositions {
  positions: BoardPosition[];
  zones: BoardPosition[];
  /** What "Play notes" walks: root to root in the chosen position, and back. */
  run: BoardCell[];
  /** Cells kept bright when one position is in focus; null = no focus. */
  focusCells: ReadonlySet<string> | null;
  positionOnly: boolean;
  setPositionOnly: (value: boolean) => void;
}

interface PositionsInput {
  key: NoteName;
  mode: FretMode;
  activeNotes: NoteName[];
  caged: CagedSelection;
  setCaged: (value: CagedSelection) => void;
  initialPositionOnly?: boolean;
}

/** Display row (0 = high e) of a STANDARD_TUNING string index (0 = low E). */
export const toCell = (n: PositionNote): BoardCell => ({
  row: DISPLAY_STRINGS.length - 1 - n.string,
  fret: n.fret,
});

export function buildPositions(
  key: NoteName,
  mode: FretMode,
  activeNotes: NoteName[]
): BoardPosition[] {
  return getActiveCAGEDShapes(key, LAST_FRET).map((shape) => {
    const window = mode === 'scale' ? scaleWindow(shape, LAST_FRET) : shape;
    return {
      ...shape,
      startFret: window.startFret,
      endFret: window.endFret,
      notes: positionNotes(activeNotes, window),
    };
  });
}

export function useFretboardPositions({
  key,
  mode,
  activeNotes,
  caged,
  setCaged,
  initialPositionOnly = false,
}: PositionsInput): FretboardPositions {
  const [positionOnly, setPositionOnlyState] = useState(initialPositionOnly);
  const positions = useMemo(() => buildPositions(key, mode, activeNotes), [key, mode, activeNotes]);

  // Focusing needs one shape; with none chosen, start from the first position
  // students learn (the E shape), or the lowest one.
  const setPositionOnly = useCallback(
    (value: boolean) => {
      setPositionOnlyState(value);
      const first = defaultPosition(positions);
      if (value && !positions.some((p) => p.shape === caged) && first) setCaged(first.shape);
    },
    [positions, caged, setCaged]
  );

  const derived = useMemo(() => {
    const single = positions.find((p) => p.shape === caged);
    const zones = caged === 'all' ? positions : single ? [single] : [];
    const played = single ?? defaultPosition(positions);
    const run = played ? rootToRootRun(played.notes, key).map(toCell) : [];
    const focusCells =
      positionOnly && single
        ? new Set(single.notes.map(toCell).map((c) => cellKey(c.row, c.fret)))
        : null;
    return { positions, zones, run, focusCells };
  }, [positions, caged, key, positionOnly]);

  return { ...derived, positionOnly, setPositionOnly };
}
