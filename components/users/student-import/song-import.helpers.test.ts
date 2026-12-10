import {
  countRoutes,
  matchLabelKey,
  parseLine,
  parseSongList,
  rowErrorParts,
  toEuropeanDate,
} from './song-import.helpers';

describe('parseLine', () => {
  it('reads title, title + date, title + author and title + author + date', () => {
    expect(parseLine('Blackbird')).toEqual({ title: 'Blackbird', author: '', date: '' });
    expect(parseLine('Wonderwall, 22.01.2026')).toEqual({
      title: 'Wonderwall',
      author: '',
      date: '22.01.2026',
    });
    expect(parseLine('Blackbird, The Beatles')).toEqual({
      title: 'Blackbird',
      author: 'The Beatles',
      date: '',
    });
    expect(parseLine('Hotel California, Eagles, 2026-01-29')).toEqual({
      title: 'Hotel California',
      author: 'Eagles',
      date: '29.01.2026',
    });
  });

  it('skips blank lines and # comments', () => {
    expect(parseLine('   ')).toBeNull();
    expect(parseLine('# a note')).toBeNull();
  });

  it('keeps a comma inside the author', () => {
    expect(parseLine('Song, Crosby, Stills, Nash, 01.02.2026')?.author).toBe(
      'Crosby, Stills, Nash'
    );
  });
});

describe('song list helpers', () => {
  it('turns ISO dates into DD.MM.YYYY and leaves the rest', () => {
    expect(toEuropeanDate('2026-01-22')).toBe('22.01.2026');
    expect(toEuropeanDate(' 32.01.2026 ')).toBe('32.01.2026');
  });

  it('parses a pasted list and counts where each row goes', () => {
    const rows = parseSongList(
      'Wonderwall, 22.01.2026\n# skip\n\nBlackbird\nYesterday, 01.02.2026'
    );
    expect(rows).toHaveLength(3);
    expect(countRoutes(rows)).toEqual({ lessons: 2, repertoire: 1 });
  });

  it('maps every match status to a word key, never the raw value', () => {
    expect(matchLabelKey('matched')).toBe('matched');
    expect(matchLabelKey('low_confidence')).toBe('low_confidence');
    expect(matchLabelKey('new')).toBe('new');
  });

  it('recognises the server’s invalid-date message', () => {
    expect(rowErrorParts('Invalid date: 32.01.2026')).toEqual({
      key: 'invalidDate',
      date: '32.01.2026',
    });
    expect(rowErrorParts('Something else')).toEqual({ key: null, text: 'Something else' });
  });
});
