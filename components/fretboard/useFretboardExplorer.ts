'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import { useSearchParams } from 'next/navigation';

import { getChordNotes, getScaleNotes, type NoteName } from '@/lib/music-theory';

import type { FretboardStyle } from './fretboard.constants';
import {
  annotateBoard,
  parseStateFromSearch,
  stateToSearch,
  FRETBOARD_PATHS,
  type AnnotatedCell,
  type BoardCell,
  type CagedSelection,
  type FretMode,
  type FretState,
} from './fretboard.helpers';
import { keepLangParam } from './fretboard-url.helpers';
import { parseViewFromSearch, withView, type FretView } from './fretboard-view.helpers';
import { useFretboardPlayback, type FretboardPlayback } from './useFretboardPlayback';
import { useFretboardNames, type FretboardNames } from './useFretboardNames';
import { useFretboardPositions, type BoardPosition } from './useFretboardPositions';

const DEFAULT_STATE: FretState = {
  key: 'A',
  mode: 'scale',
  scaleKey: 'pentatonic_minor',
  chordKey: 'minor',
  caged: 'none',
  style: 'engraved',
};

export interface SelectedCell extends BoardCell {
  note: NoteName;
}

/**
 * Which surface the tool is mounted on. The board is identical on both; only
 * the links around it differ — a link copied from the free public page must
 * open the free public page, and its "quiz me" nudge has to lead somewhere a
 * signed-out visitor can actually go.
 */
export type FretboardVariant = 'dashboard' | 'public';

export interface FretboardLinks {
  /** Base path for the shareable link. */
  base: string;
  /** Where the "quiz me on these notes" nudge points. */
  quiz: string;
}

const LINKS: Record<FretboardVariant, FretboardLinks> = {
  dashboard: { base: FRETBOARD_PATHS.dashboard, quiz: '/dashboard/skills' },
  // Self-service sign-up is closed (see app/(auth)/sign-up/page.tsx), so a
  // signed-out visitor is sent to the demo studio, where the quiz actually runs.
  public: { base: FRETBOARD_PATHS.public, quiz: '/sign-in?demo=true' },
};

export interface FretboardExplorerApi extends FretState, FretboardNames {
  setKey: (note: NoteName) => void;
  setMode: (mode: FretMode) => void;
  setScaleKey: (key: string) => void;
  setChordKey: (key: string) => void;
  setCaged: (value: CagedSelection) => void;
  setStyle: (value: FretboardStyle) => void;
  showIntervals: boolean;
  setShowIntervals: (value: boolean) => void;
  hideNonScale: boolean;
  setHideNonScale: (value: boolean) => void;
  highlightRoot: boolean;
  setHighlightRoot: (value: boolean) => void;
  positionOnly: boolean;
  setPositionOnly: (value: boolean) => void;
  /** Cells kept bright while one position is in focus (null: whole board). */
  focusCells: ReadonlySet<string> | null;
  selected: SelectedCell | null;
  selectCell: (row: number, fret: number, note: NoteName) => void;
  activeNotes: NoteName[];
  board: AnnotatedCell[][];
  cagedPositions: BoardPosition[];
  cagedZones: BoardPosition[];
  playback: FretboardPlayback;
  links: FretboardLinks;
  variant: FretboardVariant;
  /** How the board is shown, as links and presets carry it. */
  view: FretView;
  /** The whole view as a query (`?key=A&…&intervals=1`): link, preset, URL bar. */
  query: string;
}

export function useFretboardExplorer(
  variant: FretboardVariant = 'dashboard',
  /** A fixed view (`?key=…`) for a board embedded in a page: not read from or written to the URL. */
  embeddedQuery?: string
): FretboardExplorerApi {
  // Seed state from the URL on first render (consistent across SSR/hydration).
  const searchParams = useSearchParams();
  const seed = embeddedQuery ?? searchParams.toString();
  const initial = parseStateFromSearch(seed, DEFAULT_STATE);
  const initialView = parseViewFromSearch(seed);

  const [key, setKey] = useState<NoteName>(initial.key);
  const [mode, setMode] = useState<FretMode>(initial.mode);
  const [scaleKey, setScaleKey] = useState(initial.scaleKey);
  const [chordKey, setChordKey] = useState(initial.chordKey);
  const [caged, setCaged] = useState<CagedSelection>(initial.caged);
  const [style, setStyle] = useState<FretboardStyle>(initial.style);
  const [showIntervals, setShowIntervals] = useState(initialView.showIntervals);
  const [hideNonScale, setHideNonScale] = useState(initialView.hideNonScale);
  const [highlightRoot, setHighlightRoot] = useState(initialView.highlightRoot);
  const [selected, setSelected] = useState<SelectedCell | null>(null);

  const activeNotes = useMemo<NoteName[]>(() => {
    if (mode === 'scale') return getScaleNotes(key, scaleKey);
    if (mode === 'chord') return getChordNotes(key, chordKey);
    return [];
  }, [mode, key, scaleKey, chordKey]);

  const names = useFretboardNames({
    fbKey: key,
    mode,
    scaleKey,
    chordKey,
    activeNotes,
    initialFlats: initialView.flats,
    initialNaming: initialView.naming,
  });
  const { noteName, intervalName } = names;
  const board = useMemo(
    () => annotateBoard(key, activeNotes, { noteName, intervalName }),
    [key, activeNotes, noteName, intervalName]
  );

  const positions = useFretboardPositions({
    key,
    mode,
    activeNotes,
    caged,
    setCaged,
    initialPositionOnly: initialView.positionOnly,
  });
  const view: FretView = {
    showIntervals,
    hideNonScale,
    highlightRoot,
    positionOnly: positions.positionOnly,
    flats: names.flatsChoice,
    naming: names.namingChoice,
  };
  const query = withView(stateToSearch({ key, mode, scaleKey, chordKey, caged, style }), view);

  // Persist the view to the URL so what is on screen is what a copied link opens.
  useEffect(() => {
    if (embeddedQuery !== undefined) return;
    const search = keepLangParam(query, window.location.search);
    window.history.replaceState(null, '', `${window.location.pathname}${search}`);
  }, [query, embeddedQuery]);
  const playback = useFretboardPlayback(positions.run);
  const { pluck } = playback;

  const selectCell = useCallback(
    (row: number, fret: number, note: NoteName) => {
      setSelected({ row, fret, note });
      pluck(row, fret);
    },
    [pluck]
  );

  return {
    key,
    setKey,
    mode,
    setMode,
    scaleKey,
    setScaleKey,
    chordKey,
    setChordKey,
    caged,
    setCaged,
    style,
    setStyle,
    ...names,
    showIntervals,
    setShowIntervals,
    hideNonScale,
    setHideNonScale,
    highlightRoot,
    setHighlightRoot,
    positionOnly: positions.positionOnly,
    setPositionOnly: positions.setPositionOnly,
    focusCells: positions.focusCells,
    selected,
    selectCell,
    activeNotes,
    board,
    cagedPositions: positions.positions,
    cagedZones: positions.zones,
    playback,
    links: LINKS[variant],
    variant,
    view,
    query,
  };
}
