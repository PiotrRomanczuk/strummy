import type { NoteNaming } from '@/lib/music-theory';

/**
 * How the board is shown, beside what it shows (FretState): the switches a
 * teacher sets before sending a link or saving a preset. Only values that
 * differ from the default go into the query, so old links read the same.
 */
export interface FretView {
  showIntervals: boolean;
  hideNonScale: boolean;
  highlightRoot: boolean;
  positionOnly: boolean;
  /** Sharps or flats picked by hand; null = follow the key. */
  flats: boolean | null;
  /** Note names picked by hand; null = follow the interface language. */
  naming: NoteNaming | null;
}

export const DEFAULT_VIEW: FretView = {
  showIntervals: false,
  hideNonScale: false,
  highlightRoot: true,
  positionOnly: false,
  flats: null,
  naming: null,
};

type Switch = 'showIntervals' | 'hideNonScale' | 'highlightRoot' | 'positionOnly';

/** Query parameter of each switch; present = the opposite of its default. */
const SWITCHES: Record<Switch, string> = {
  showIntervals: 'intervals',
  hideNonScale: 'only',
  highlightRoot: 'noroot',
  positionOnly: 'position',
};

const ACCIDENTALS = { sharp: false, flat: true } as const;
const NAMINGS = { b: 'en', h: 'pl' } as const;

export function parseViewFromSearch(search: string): FretView {
  const params = new URLSearchParams(search);
  const view = { ...DEFAULT_VIEW };
  for (const [name, param] of Object.entries(SWITCHES) as [Switch, string][]) {
    if (params.get(param) === '1') view[name] = !DEFAULT_VIEW[name];
  }
  const accidental = params.get('acc');
  if (accidental === 'sharp' || accidental === 'flat') view.flats = ACCIDENTALS[accidental];
  const names = params.get('names');
  if (names === 'b' || names === 'h') view.naming = NAMINGS[names];
  return view;
}

/** Adds the view's non-default values to a `?key=…` query from stateToSearch. */
export function withView(search: string, view: FretView): string {
  const params = new URLSearchParams(search);
  for (const [name, param] of Object.entries(SWITCHES) as [Switch, string][]) {
    if (view[name] !== DEFAULT_VIEW[name]) params.set(param, '1');
  }
  if (view.flats !== null) params.set('acc', view.flats ? 'flat' : 'sharp');
  if (view.naming) params.set('names', view.naming === 'pl' ? 'h' : 'b');
  return `?${params.toString()}`;
}
