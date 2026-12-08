import {
  hasTechnique,
  isMainTechnique,
  MAIN_TECHNIQUES,
  MARKS_ALWAYS,
  MIN_MARKS,
  songTechniques,
  strengthOf,
  STORED_TECHNIQUE_KEYS,
} from './song-techniques';

describe('hasTechnique boundaries', () => {
  it.each([
    ['one mark below the minimum, tiny song', MIN_MARKS - 1, 10, false],
    ['the minimum marks at exactly 1% of the notes', MIN_MARKS, 800, true],
    ['the minimum marks just under 1%', MIN_MARKS, 801, false],
    ['the minimum marks in a song of exactly that many notes', MIN_MARKS, MIN_MARKS, true],
    ['one mark below the always limit in a huge song', MARKS_ALWAYS - 1, 1_000_000, false],
    ['the always limit in a huge song', MARKS_ALWAYS, 1_000_000, true],
    ['one note, many marks', 50, 1, true],
    ['one note, one mark', 1, 1, false],
  ])('%s', (_name, count, noteCount, expected) => {
    expect(hasTechnique(count, noteCount)).toBe(expected);
  });

  it.each([
    ['no marks', 0, 100],
    ['negative marks', -5, 100],
    ['no notes', 30, 0],
    ['negative notes', 30, -10],
    ['NaN marks', Number.NaN, 100],
    ['NaN notes', 30, Number.NaN],
  ])('is false for %s', (_name, count, noteCount) => {
    expect(hasTechnique(count, noteCount)).toBe(false);
  });
});

describe('strengthOf boundaries', () => {
  it.each([
    [0, 'little'],
    [0.0299, 'little'],
    [0.03, 'regular'],
    [0.0999, 'regular'],
    [0.1, 'lot'],
    [1, 'lot'],
    [7, 'lot'],
    [-0.5, 'little'],
    [Number.NaN, 'little'],
  ])('share %p is %s', (share, expected) => {
    expect(strengthOf(share)).toBe(expected);
  });
});

describe('songTechniques edge cases', () => {
  it('is empty for no counts, a song without notes, and counts that are all too low', () => {
    expect(songTechniques({}, 100)).toEqual([]);
    expect(songTechniques({ slide: 50 }, 0)).toEqual([]);
    expect(songTechniques({ slide: 3, bend: 7 }, 100)).toEqual([]);
  });

  it.each([
    ['text', '30'],
    ['null', null],
    ['undefined', undefined],
    ['an object', { count: 30 }],
    ['an array', [30]],
    ['a boolean', true],
    ['NaN', Number.NaN],
    ['a negative number', -30],
  ])('ignores a count that is %s', (_name, value) => {
    expect(songTechniques({ slide: value }, 100)).toEqual([]);
  });

  it('ignores keys that are not main techniques, also prototype names', () => {
    expect(
      songTechniques({ stroke_down: 90, grace: 90, Slide: 90, __proto__: 90, toString: 90 }, 100)
    ).toEqual([]);
  });

  it('orders ties in catalogue order', () => {
    const out = songTechniques({ bend: 30, slide: 30, hammer_pull: 30 }, 100);
    expect(out.map((t) => t.key)).toEqual(['hammer_pull', 'slide', 'bend']);
  });

  it('gives the same order whatever order the keys come in', () => {
    const a = songTechniques({ slide: 10, bend: 40, tapping: 25 }, 200);
    const b = songTechniques({ tapping: 25, bend: 40, slide: 10 }, 200);
    expect(a).toEqual(b);
    expect(a.map((t) => t.key)).toEqual(['bend', 'tapping', 'slide']);
  });

  it('reports a share above 1 as "lot" when there are more marks than notes', () => {
    expect(songTechniques({ vibrato: 30 }, 10)).toEqual([
      { key: 'vibrato', count: 30, share: 3, strength: 'lot' },
    ]);
  });

  it('gives the right strength at each share boundary', () => {
    const out = songTechniques({ slide: 30, bend: 100, vibrato: 25 }, 1000);
    expect(out.map((t) => [t.key, t.strength])).toEqual([
      ['bend', 'lot'],
      ['slide', 'regular'],
      ['vibrato', 'little'],
    ]);
  });

  it('does not mutate the counts it reads', () => {
    const counts = Object.freeze({ slide: 30, bend: 40 });
    expect(songTechniques(counts, 100)).toHaveLength(2);
    expect(counts).toEqual({ slide: 30, bend: 40 });
  });
});

describe('technique catalogue', () => {
  it('has no duplicate keys and stores every main technique', () => {
    expect(new Set(MAIN_TECHNIQUES).size).toBe(MAIN_TECHNIQUES.length);
    expect(new Set(STORED_TECHNIQUE_KEYS).size).toBe(STORED_TECHNIQUE_KEYS.length);
    expect(MAIN_TECHNIQUES.every((k) => STORED_TECHNIQUE_KEYS.includes(k))).toBe(true);
  });

  it.each(['', 'Slide', ' slide', 'slide ', 'stroke_up', 'constructor', '😀'])(
    'does not know %p as a main technique',
    (key) => {
      expect(isMainTechnique(key)).toBe(false);
    }
  );
});
