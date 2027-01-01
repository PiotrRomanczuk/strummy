import { pillLabel } from './student-pill.helpers';

const s = (id: string, name: string | null, email: string | null = null) => ({ id, name, email });

describe('pillLabel (#3745)', () => {
  it('uses the first name when it is unique', () => {
    const all = [s('1', 'Emma Wright'), s('2', 'Jan Kowalski')];
    expect(pillLabel(all[0], all)).toBe('Emma');
  });

  it('adds the surname initial when two students share a first name', () => {
    const all = [s('1', 'Emma Wright'), s('2', 'Emma Nowak')];
    expect(pillLabel(all[0], all)).toBe('Emma W.');
    expect(pillLabel(all[1], all)).toBe('Emma N.');
  });

  it('falls back to the full name when the initial clashes too', () => {
    const all = [s('1', 'AUDYT1215-B Uczeń Brak'), s('2', 'AUDYT1215-B Uczeń Bis')];
    expect(pillLabel(all[0], all)).toBe('AUDYT1215-B Uczeń Brak');
    expect(pillLabel(all[1], all)).toBe('AUDYT1215-B Uczeń Bis');
  });

  it('uses the e-mail when there is no name', () => {
    const all = [s('1', null, 'kid@example.com'), s('2', 'Emma Wright')];
    expect(pillLabel(all[0], all)).toBe('kid@example.com');
  });

  it('treats names that differ only in case as the same name (#1573 review)', () => {
    const all = [
      { id: '1', name: 'emma Nowak' },
      { id: '2', name: 'Emma Wright' },
    ];
    expect(pillLabel(all[0], all)).toBe('emma N.');
    expect(pillLabel(all[1], all)).toBe('Emma W.');
  });
});
