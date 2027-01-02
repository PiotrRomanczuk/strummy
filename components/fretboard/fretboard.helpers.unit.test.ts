/**
 * The view in the address bar, in both directions and for every view the board
 * can show. The same string is the shared link and the saved preset, so a view
 * that does not survive the trip is a lesson link that opens something else.
 */

import {
  CAGED_ORDER,
  CHORD_DEFINITIONS,
  CHROMATIC_NOTES,
  SCALE_DEFINITIONS,
  formatNote,
  getScaleNotes,
} from '@/lib/music-theory';
import { FretboardPresetSchema } from '@/schemas/FretboardPresetSchema';

import { noteMidi } from './fretboard-audio.helpers';
import {
  DISPLAY_STRINGS,
  DISPLAY_STRING_LABELS,
  FRETBOARD_STYLES,
  FRET_NUMBER_MARKS,
  INLAY_FRETS,
  LAST_FRET,
  OPEN_STRING_MIDI,
  STRING_THICKNESS,
} from './fretboard.constants';
import {
  annotateBoard,
  normalizeKey,
  parseStateFromSearch,
  stateToSearch,
  type CagedSelection,
  type FretState,
} from './fretboard.helpers';
import { parseViewFromSearch, withView, type FretView } from './fretboard-view.helpers';
import { keepLangParam } from './fretboard-url.helpers';

/** What the explorer opens without a query; links leave these CAGED and style values out. */
const DEFAULTS: FretState = {
  key: 'A',
  mode: 'scale',
  scaleKey: 'pentatonic_minor',
  chordKey: 'minor',
  caged: 'none',
  style: 'engraved',
};

const SHAPES: CagedSelection[] = ['none', ...CAGED_ORDER, 'all'];

const everyState: FretState[] = CHROMATIC_NOTES.flatMap((key) =>
  FRETBOARD_STYLES.flatMap(({ value: style }) =>
    SHAPES.flatMap((caged) => [
      ...Object.keys(SCALE_DEFINITIONS).map((scaleKey): FretState => ({
        ...DEFAULTS,
        key,
        style,
        caged,
        mode: 'scale',
        scaleKey,
      })),
      ...Object.keys(CHORD_DEFINITIONS).map((chordKey): FretState => ({
        ...DEFAULTS,
        key,
        style,
        caged,
        mode: 'chord',
        chordKey,
      })),
      { ...DEFAULTS, key, style, caged, mode: 'off' },
    ])
  )
);

const everyView: FretView[] = [true, false].flatMap((showIntervals) =>
  [true, false].flatMap((hideNonScale) =>
    [true, false].flatMap((highlightRoot) =>
      [true, false].flatMap((positionOnly) =>
        [null, true, false].flatMap((flats) =>
          ([null, 'en', 'pl'] as const).map((naming) => ({
            showIntervals,
            hideNonScale,
            highlightRoot,
            positionOnly,
            flats,
            naming,
          }))
        )
      )
    )
  )
);

describe('a link opens the view it was made from', () => {
  it('for every key, scale, chord, CAGED shape and board finish', () => {
    const changed = everyState.filter((state) => {
      const back = parseStateFromSearch(stateToSearch(state), DEFAULTS);
      return JSON.stringify(back) !== JSON.stringify(state);
    });
    expect(everyState).toHaveLength(12 * 3 * 7 * 25);
    expect(changed).toEqual([]);
  });

  it('for every combination of the display switches, whatever the board shows', () => {
    const search = stateToSearch({ ...DEFAULTS, key: 'F#', caged: 'all', style: 'mono' });
    for (const view of everyView) {
      const query = withView(search, view);
      expect(parseViewFromSearch(query)).toEqual(view);
      expect(parseStateFromSearch(query, DEFAULTS)).toMatchObject({ key: 'F#', caged: 'all' });
    }
  });

  it('and every one of them can be saved as a preset', () => {
    const [longest] = everyState.map(stateToSearch).sort((a, b) => b.length - a.length);
    const queries = [
      ...everyState.map(stateToSearch),
      ...everyView.map((v) => withView(longest, v)),
    ];
    const refused = queries.filter(
      (query) => !FretboardPresetSchema.safeParse({ name: 'x', query }).success
    );
    expect(refused).toEqual([]);
  });

  it('keeps ?lang= next to the view and never twice', () => {
    const search = keepLangParam('?key=F%23&mode=off', '?lang=pl&lang=en&key=C');
    expect(new URLSearchParams(search).getAll('lang')).toEqual(['pl']);
    expect(parseStateFromSearch(search, DEFAULTS)).toMatchObject({ key: 'F#', mode: 'off' });
  });

  it('leaves the query string alone when the address has no ?lang=', () => {
    expect(keepLangParam('?key=A&mode=scale', '?key=C')).toBe('?key=A&mode=scale');
  });
});

describe('a link typed or cut by hand', () => {
  it.each(CHROMATIC_NOTES.map((note) => [note, formatNote(note, true)] as const))(
    'finds the key %s under its flat name %s and in lower case',
    (note, flat) => {
      for (const written of [note, flat, note.toLowerCase(), flat.toLowerCase()]) {
        expect(normalizeKey(written)).toBe(note);
      }
    }
  );

  it.each(['', '?', '?key', '?key=', '?key=%', '?&&&', '?key=A&key=C', 'not a query'])(
    'opens %p without an error',
    (search) => {
      expect(parseStateFromSearch(search, DEFAULTS)).toEqual(DEFAULTS);
    }
  );

  it('takes the good values and falls back for the bad ones only', () => {
    expect(
      parseStateFromSearch('?key=Bb&mode=chord&chord=nope&caged=g&style=Mono', DEFAULTS)
    ).toEqual({ ...DEFAULTS, key: 'A#', mode: 'chord', caged: 'G' });
  });
});

describe('the drawn neck', () => {
  it('has one name, label, pitch and gauge per string, thickest at the bottom', () => {
    for (const list of [DISPLAY_STRING_LABELS, OPEN_STRING_MIDI, STRING_THICKNESS]) {
      expect(list).toHaveLength(DISPLAY_STRINGS.length);
    }
    expect(DISPLAY_STRING_LABELS.map((label) => label.toUpperCase())).toEqual(DISPLAY_STRINGS);
    expect([...STRING_THICKNESS].sort((a, b) => a - b)).toEqual(STRING_THICKNESS);
  });

  it('sounds the note it shows, on every string and fret', () => {
    annotateBoard('C', getScaleNotes('C', 'chromatic')).forEach((row, rowIndex) => {
      row.forEach((cell, fret) => {
        expect(CHROMATIC_NOTES[noteMidi(rowIndex, fret) % 12]).toBe(cell.note);
      });
    });
  });

  it('marks only frets that are drawn', () => {
    for (const fret of [...INLAY_FRETS, ...FRET_NUMBER_MARKS]) {
      expect(fret).toBeGreaterThan(0);
      expect(fret).toBeLessThanOrEqual(LAST_FRET);
    }
  });
});
