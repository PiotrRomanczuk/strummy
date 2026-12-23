import { MAX_TAB_WIDTH, renderTab } from './tab-render';

const lines = (tab: string) => tab.split('\n');

describe('renderTab', () => {
  it('puts each note on its string, high e on top, with bar lines', () => {
    const tab = renderTab([
      [
        { string: 0, fret: 3 },
        { string: 5, fret: 1 },
      ],
      [{ string: 3, fret: 2 }],
    ]);

    expect(lines(tab)).toEqual([
      'e|---1-|---|',
      'B|-----|---|',
      'G|-----|-2-|',
      'D|-----|---|',
      'A|-----|---|',
      'E|-3---|---|',
    ]);
  });

  it('widens the whole column for a two-digit fret', () => {
    const tab = renderTab([
      [
        { string: 5, fret: 9 },
        { string: 4, fret: 12 },
        { string: 5, fret: 7 },
      ],
    ]);

    expect(lines(tab)).toEqual([
      'e|-9----7-|',
      'B|---12---|',
      'G|--------|',
      'D|--------|',
      'A|--------|',
      'E|--------|',
    ]);
  });

  it('prints a hammer-on or pull-off in place of the dash before the note', () => {
    const tab = renderTab([
      [
        { string: 4, fret: 5 },
        { string: 4, fret: 7, link: 'h' },
        { string: 4, fret: 5, link: 'p' },
      ],
    ]);

    expect(lines(tab)[1]).toBe('B|-5h7p5-|');
    expect(lines(tab)[0]).toBe('e|-------|');
  });

  it('keeps the width when a link sits next to a two-digit fret', () => {
    const tab = renderTab([
      [
        { string: 4, fret: 10 },
        { string: 4, fret: 12, link: 'h' },
        { string: 4, fret: 9, link: 'p' },
      ],
    ]);

    expect(lines(tab)[1]).toBe('B|-10h12p9-|');
    expect(new Set(lines(tab).map((line) => line.length)).size).toBe(1);
  });

  it('puts a link on the first note of a bar in place of the leading dash', () => {
    const tab = renderTab([[{ string: 0, fret: 3, link: 'h' }]]);

    expect(lines(tab)[5]).toBe('E|h3-|');
  });

  it('starts a new system after a blank line without splitting a bar', () => {
    const bar = Array.from({ length: 8 }, () => ({ string: 2, fret: 10 }));
    const systems = renderTab([bar, bar, bar]).split('\n\n');

    expect(systems).toHaveLength(2);
    for (const system of systems) {
      expect(lines(system)).toHaveLength(6);
      expect(new Set(lines(system).map((line) => line.length)).size).toBe(1);
      expect(lines(system)[0].length).toBeLessThanOrEqual(MAX_TAB_WIDTH);
    }
  });

  it('keeps a bar longer than the limit in one system', () => {
    const bar = Array.from({ length: 40 }, () => ({ string: 0, fret: 1 }));

    expect(renderTab([bar]).split('\n\n')).toHaveLength(1);
  });

  it('renders nothing for no bars', () => {
    expect(renderTab([])).toBe('');
  });

  it('rejects an empty bar', () => {
    expect(() => renderTab([[]])).toThrow('Empty bar');
  });

  it.each([-1, 6, 1.5])('rejects string %s', (string) => {
    expect(() => renderTab([[{ string, fret: 1 }]])).toThrow('Invalid string');
  });

  it.each([-1, 2.5, Number.NaN])('rejects fret %s', (fret) => {
    expect(() => renderTab([[{ string: 0, fret }]])).toThrow('Invalid fret');
  });
});
