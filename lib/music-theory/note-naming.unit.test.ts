import { NOTE_NAMINGS, nameNotes } from './note-naming';

describe('nameNotes', () => {
  it('leaves English names untouched', () => {
    expect(nameNotes('Bb7', 'en')).toBe('Bb7');
    expect(nameNotes('Bm', 'en')).toBe('Bm');
  });

  it.each([
    ['B', 'H'],
    ['Bm', 'Hm'],
    ['B7', 'H7'],
    ['B3', 'H3'],
    // B-flat is "B" in Polish, B is "H".
    ['Bb', 'B'],
    ['Bb7', 'B7'],
    ['Bbm', 'Bm'],
    ['C', 'C'],
    ['F#m', 'F#m'],
    ['Eb', 'Eb'],
  ])('renames %s as %s for the Polish system', (label, expected) => {
    expect(nameNotes(label, 'pl')).toBe(expected);
  });

  it('renames every B in a label, once each', () => {
    expect(nameNotes('B/Bb', 'pl')).toBe('H/B');
    expect(nameNotes('Bm7/B', 'pl')).toBe('Hm7/H');
    expect(nameNotes('', 'pl')).toBe('');
  });

  it('lists both namings', () => {
    expect([...NOTE_NAMINGS]).toEqual(['en', 'pl']);
  });
});
