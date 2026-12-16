import { getActiveCAGEDShapes, type CagedShape } from './caged';
import { getChordNotes } from './chords';
import type { NoteName } from './notes';
import {
  defaultPosition,
  positionNotes,
  rootToRootRun,
  scaleWindow,
  type PositionNote,
} from './positions';
import { getScaleNotes } from './scales';

/** Frets per string, low E first: the way a scale chart reads. */
function pattern(notes: PositionNote[]): number[][] {
  return [0, 1, 2, 3, 4, 5].map((s) => notes.filter((n) => n.string === s).map((n) => n.fret));
}

function scalePosition(root: NoteName, scale: string, shape: CagedShape) {
  const position = getActiveCAGEDShapes(root).find((p) => p.shape === shape);
  if (!position) throw new Error(`no ${shape} shape for ${root}`);
  const window = scaleWindow(position);
  return { window, notes: positionNotes(getScaleNotes(root, scale), window) };
}

describe('scale positions', () => {
  it('A major, E shape: frets 4–7, the full standard pattern', () => {
    const { window, notes } = scalePosition('A', 'major', 'E');
    expect(window).toEqual({ startFret: 4, endFret: 8 });
    expect(pattern(notes)).toEqual([
      [4, 5, 7],
      [4, 5, 7],
      [4, 6, 7],
      [4, 6, 7],
      [5, 7],
      [4, 5, 7],
    ]);
  });

  it('A major covers all five CAGED shapes without dropping a tone', () => {
    for (const shape of ['C', 'A', 'G', 'E', 'D'] as CagedShape[]) {
      const { notes } = scalePosition('A', 'major', shape);
      expect(new Set(notes.map((n) => n.note)).size).toBe(7);
      // Each string holds a playable 2–3 notes; each pitch appears once.
      pattern(notes).forEach((frets) => expect(frets.length).toBeGreaterThanOrEqual(2));
      expect(new Set(notes.map((n) => n.midi)).size).toBe(notes.length);
    }
  });

  it('A major, G shape: frets 1–5, the shape below the E shape', () => {
    const { notes } = scalePosition('A', 'major', 'G');
    expect(pattern(notes)).toEqual([
      [2, 4, 5],
      [2, 4, 5],
      [2, 4],
      [1, 2, 4],
      [2, 3, 5],
      [2, 4, 5],
    ]);
  });

  it('A minor pentatonic, E shape: the first box, frets 5–8', () => {
    const { notes } = scalePosition('A', 'pentatonic_minor', 'E');
    expect(pattern(notes)).toEqual([
      [5, 8],
      [5, 7],
      [5, 7],
      [5, 7],
      [5, 8],
      [5, 8],
    ]);
  });

  it('keeps an open-position window five frets wide', () => {
    // E major, E shape sits at the nut: the G# on fret 4 must stay in.
    const { window, notes } = scalePosition('E', 'major', 'E');
    expect(window).toEqual({ startFret: 0, endFret: 4 });
    expect(pattern(notes)[0]).toEqual([0, 2, 4]);
  });

  it('keeps a window at the top of the neck on the neck', () => {
    expect(scaleWindow({ shape: 'E', startFret: 14, endFret: 15, rootFret: 14 }, 15)).toEqual({
      startFret: 11,
      endFret: 15,
    });
  });

  it('arpeggiates a chord in its own shape: the E-shape barre chord', () => {
    const position = getActiveCAGEDShapes('A').find((p) => p.shape === 'E')!;
    const notes = positionNotes(getChordNotes('A', 'major'), position);
    expect(notes.map((n) => n.note)).toEqual(['A', 'E', 'A', 'C#', 'E', 'A']);
  });
});

describe('rootToRootRun', () => {
  it('goes from the lowest root to the highest and back', () => {
    const { notes } = scalePosition('A', 'major', 'E');
    const run = rootToRootRun(notes, 'A');
    expect(run[0]).toMatchObject({ string: 0, fret: 5, note: 'A' });
    const top = run[Math.floor(run.length / 2)];
    expect(top).toMatchObject({ string: 5, fret: 5, note: 'A' });
    expect(run[run.length - 1]).toEqual(run[0]);
    // Two octaves of a seven-note scale: 15 up, 14 back down.
    expect(run).toHaveLength(29);
  });

  it('plays the whole position when it holds a single root', () => {
    const notes: PositionNote[] = [
      { string: 0, fret: 5, note: 'A', midi: 45 },
      { string: 0, fret: 7, note: 'B', midi: 47 },
      { string: 1, fret: 4, note: 'C#', midi: 49 },
    ];
    expect(rootToRootRun(notes, 'A').map((n) => n.note)).toEqual(['A', 'B', 'C#', 'B', 'A']);
  });

  it('returns nothing for an empty position', () => {
    expect(rootToRootRun([], 'A')).toEqual([]);
  });
});

describe('defaultPosition', () => {
  it('prefers the E shape, else the lowest position', () => {
    expect(defaultPosition([{ shape: 'C' as const }, { shape: 'E' as const }])?.shape).toBe('E');
    expect(defaultPosition([{ shape: 'G' as const }, { shape: 'D' as const }])?.shape).toBe('G');
    expect(defaultPosition([])).toBeUndefined();
  });
});
