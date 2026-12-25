import { getChordNotes, getScaleNotes } from '@/lib/music-theory';

import { buildPositions, toCell } from './useFretboardPositions';

describe('buildPositions', () => {
  it('uses the five-fret scale window in scale mode', () => {
    const positions = buildPositions('A', 'scale', getScaleNotes('A', 'major'));
    const e = positions.find((p) => p.shape === 'E');
    expect(e).toMatchObject({ startFret: 4, endFret: 8 });
    expect(e?.notes).toHaveLength(17);
  });

  it('keeps the chord shape in chord mode', () => {
    const positions = buildPositions('G', 'chord', getChordNotes('G', 'major'));
    expect(positions.find((p) => p.shape === 'E')).toMatchObject({ startFret: 3, endFret: 6 });
  });

  it('has windows but no notes with the overlay off', () => {
    const positions = buildPositions('A', 'off', []);
    expect(positions).toHaveLength(5);
    positions.forEach((p) => expect(p.notes).toEqual([]));
  });
});

describe('toCell', () => {
  it('maps the low E string to the bottom display row', () => {
    expect(toCell({ string: 0, fret: 5, note: 'A', midi: 45 })).toEqual({ row: 5, fret: 5 });
    expect(toCell({ string: 5, fret: 5, note: 'A', midi: 69 })).toEqual({ row: 0, fret: 5 });
  });
});
