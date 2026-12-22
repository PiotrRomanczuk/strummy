import { chapterBlock, degreeChord } from './chapter-blocks.helpers';

describe('chapterBlock: bars', () => {
  it('reads the keys and one degree per bar', () => {
    expect(chapterBlock('bars', 'keys: A, E, G\nI I I I | IV IV I I | V IV I V\n')).toEqual({
      kind: 'bars',
      keys: ['A', 'E', 'G'],
      degrees: [0, 0, 0, 0, 3, 3, 0, 0, 4, 3, 0, 4],
    });
  });

  it('works without keys (degrees only) and across lines', () => {
    expect(chapterBlock('bars', 'I IV\nV I')).toEqual({
      kind: 'bars',
      keys: [],
      degrees: [0, 3, 4, 0],
    });
  });

  it('stays a code block on an unknown key, an unknown degree or no bars', () => {
    expect(chapterBlock('bars', 'keys: X\nI IV')).toBeNull();
    expect(chapterBlock('bars', 'keys: constructor\nI IV')).toBeNull();
    expect(chapterBlock('bars', 'I IV VIII')).toBeNull();
    expect(chapterBlock('bars', 'i iv')).toBeNull();
    expect(chapterBlock('bars', 'keys: A')).toBeNull();
    expect(chapterBlock('bars', Array(49).fill('I').join(' '))).toBeNull();
  });
});

describe('chapterBlock: chord', () => {
  it('reads a name and a six-string shape per line', () => {
    expect(chapterBlock('chord', 'A x02220\nAm x02210')).toEqual({
      kind: 'chord',
      voicings: [
        { name: 'A', frets: [null, 0, 2, 2, 2, 0], fingers: Array(6).fill(null), baseFret: 1 },
        { name: 'Am', frets: [null, 0, 2, 2, 1, 0], fingers: Array(6).fill(null), baseFret: 1 },
      ],
    });
  });

  it('starts a shape up the neck at its lowest fret, dashes for two-digit frets', () => {
    const block = chapterBlock('chord', 'G 355433\nC 8-10-10-9-8-8');
    expect(block?.kind === 'chord' && block.voicings.map((v) => v.baseFret)).toEqual([1, 8]);
    expect(block?.kind === 'chord' && block.voicings[1].frets).toEqual([8, 10, 10, 9, 8, 8]);
  });

  it('stays a code block on a wrong shape, extra words or more than four chords', () => {
    expect(chapterBlock('chord', 'Am x0221')).toBeNull();
    expect(chapterBlock('chord', 'Am x0221y')).toBeNull();
    expect(chapterBlock('chord', 'Am x02210 open')).toBeNull();
    expect(chapterBlock('chord', 'Am')).toBeNull();
    expect(chapterBlock('chord', Array(5).fill('Am x02210').join('\n'))).toBeNull();
  });
});

describe('chapterBlock: strum', () => {
  it('reads hits and misses; a miss keeps the swing of its slot', () => {
    expect(chapterBlock('strum', '4/4\nD - D - D U - U')).toEqual({
      kind: 'strum',
      metre: '4/4',
      strokes: [
        { direction: 'down', isHit: true },
        { direction: 'up', isHit: false },
        { direction: 'down', isHit: true },
        { direction: 'up', isHit: false },
        { direction: 'down', isHit: true },
        { direction: 'up', isHit: true },
        { direction: 'down', isHit: false },
        { direction: 'up', isHit: true },
      ],
    });
  });

  it('needs no metre', () => {
    const block = chapterBlock('strum', 'D U D U');
    expect(block?.kind === 'strum' && block.metre).toBeNull();
  });

  it('stays a code block on any other mark or more than sixteen slots', () => {
    expect(chapterBlock('strum', 'D x U')).toBeNull();
    expect(chapterBlock('strum', '4/4')).toBeNull();
    expect(chapterBlock('strum', Array(17).fill('D').join(' '))).toBeNull();
  });
});

describe('chapterBlock: check', () => {
  it('splits the question from the answer at the --- line', () => {
    expect(chapterBlock('check', 'Jaki akord grasz?\n---\nH7. Takt 9 to stopień V.\n')).toEqual({
      kind: 'check',
      question: 'Jaki akord grasz?',
      answer: 'H7. Takt 9 to stopień V.',
    });
  });

  it('stays a code block without an answer or with two separators', () => {
    expect(chapterBlock('check', 'Pytanie bez odpowiedzi')).toBeNull();
    expect(chapterBlock('check', 'Pytanie\n---\n')).toBeNull();
    expect(chapterBlock('check', 'a\n---\nb\n---\nc')).toBeNull();
  });
});

describe('chapterBlock: everything else', () => {
  it('leaves other languages and plain code alone', () => {
    expect(chapterBlock(null, 'e|---0---|')).toBeNull();
    expect(chapterBlock('js', 'I IV V')).toBeNull();
    expect(chapterBlock('fretboard', '?key=C')).toBeNull();
    expect(chapterBlock('constructor', 'I IV V')).toBeNull();
  });
});

describe('degreeChord', () => {
  it('names the chord of a degree in the major key', () => {
    expect([0, 3, 4].map((degree) => degreeChord('A', degree))).toEqual(['A', 'D', 'E']);
    expect([0, 3, 4].map((degree) => degreeChord('E', degree))).toEqual(['E', 'A', 'B']);
  });

  it('writes flats in flat keys', () => {
    expect([0, 3, 4].map((degree) => degreeChord('F', degree))).toEqual(['F', 'Bb', 'C']);
    expect(degreeChord('Bb', 0)).toBe('Bb');
    expect([0, 3, 4].map((degree) => degreeChord('Gb', degree))).toEqual(['Gb', 'Cb', 'Db']);
    expect([0, 3, 4].map((degree) => degreeChord('Cb', degree))).toEqual(['Cb', 'Fb', 'Gb']);
  });
});
