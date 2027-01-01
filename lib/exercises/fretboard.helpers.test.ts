import { lowestMidiOnString, noteSlug } from './fretboard.helpers';

describe('noteSlug', () => {
  it('lower-cases a natural note and spells out a sharp', () => {
    expect(noteSlug('A')).toBe('a');
    expect(noteSlug('F#')).toBe('f-sharp');
    expect(noteSlug('C#')).toBe('c-sharp');
  });
});

describe('lowestMidiOnString', () => {
  it('finds the open string, or the octave above when the nut is excluded', () => {
    expect(lowestMidiOnString('E', 0)).toBe(40);
    expect(lowestMidiOnString('E', 0, 1)).toBe(52);
    expect(lowestMidiOnString('C', 3)).toBe(60);
  });
});
