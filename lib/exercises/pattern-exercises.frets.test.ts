/**
 * Every expected fret here is typed by hand from the fretboard, never derived
 * from the music-theory helpers, so a wrong fret fails. A note is written
 * `string:fret`, string 0 = low E … 5 = high e.
 */
import { exerciseDrafts, patternExercises } from '.';

const notesOf = (key: string): string[] => {
  const draft = exerciseDrafts().find((d) => d.key === key);
  if (!draft) throw new Error(`No exercise ${key}`);
  return draft.bars.flat().map(({ string, fret }) => `${string}:${fret}`);
};
const list = (text: string): string[] => text.split(' ');

const KEYS = [
  'spider-1234-pos5-up-down',
  'spider-1234-pos1-up-down',
  'spider-1324-pos5',
  'spider-1423-pos5',
  'spider-4321-pos5',
  'spider-1243-pos5',
  'spider-1234-pos5-string-skipping',
  'spider-1234-position-shift',
  'major-scale-c-open',
  'major-scale-g-open',
  'major-scale-d-open',
  'major-scale-a-open',
  'major-scale-e-open',
  'natural-minor-scale-a-open',
  'natural-minor-scale-e-open',
  'natural-minor-scale-d-open',
  'major-scale-c-open-thirds',
  'minor-pentatonic-a-box1',
  'minor-pentatonic-a-box2',
  'minor-pentatonic-a-box3',
  'minor-pentatonic-a-box4',
  'minor-pentatonic-a-box5',
  'major-pentatonic-g-box1',
  'minor-pentatonic-a-box1-threes',
  'natural-minor-scale-a-pos5-two-octaves',
  'triad-arpeggio-c-root-gbe',
  'triad-arpeggio-g-root-gbe',
  'triad-arpeggio-d-root-gbe',
  'triad-arpeggio-am-root-gbe',
  'triad-arpeggio-em-root-gbe',
  'triad-arpeggio-dm-root-gbe',
  'hammer-on-pull-off-b-string-pos5',
  'arpeggio-pattern-em-bass-32123',
  'arpeggio-pattern-am-bass-32123',
  'arpeggio-pattern-c-bass-32123',
  'arpeggio-pattern-g-bass-32123',
  'arpeggio-pattern-d-bass-32123',
];

it('keeps every key, in order', () => {
  expect(patternExercises().map((exercise) => exercise.key)).toEqual(KEYS);
});

describe('pentatonic boxes', () => {
  // Two frets per string, low E to high e.
  it.each([
    ['minor-pentatonic-a-box1', '5-8 5-7 5-7 5-7 5-8 5-8'],
    ['minor-pentatonic-a-box2', '8-10 7-10 7-10 7-9 8-10 8-10'],
    ['minor-pentatonic-a-box3', '10-12 10-12 10-12 9-12 10-13 10-12'],
    ['minor-pentatonic-a-box4', '12-15 12-15 12-14 12-14 13-15 12-15'],
    ['minor-pentatonic-a-box5', '3-5 3-5 2-5 2-5 3-5 3-5'],
    ['major-pentatonic-g-box1', '3-5 2-5 2-5 2-4 3-5 3-5'],
  ])('%s', (key, table) => {
    const expected = list(table).flatMap((pair, string) =>
      pair.split('-').map((fret) => `${string}:${fret}`)
    );

    expect(notesOf(key).slice(0, 12)).toEqual(expected);
    expect(notesOf(key).slice(11)).toEqual([...expected].reverse());
  });
});

describe('scales, ascending', () => {
  it.each([
    ['major-scale-c-open', '1:3 2:0 2:2 2:3 3:0 3:2 4:0 4:1'],
    ['major-scale-g-open', '0:3 1:0 1:2 1:3 2:0 2:2 2:4 3:0'],
    ['major-scale-d-open', '2:0 2:2 2:4 3:0 3:2 4:0 4:2 4:3'],
    ['major-scale-a-open', '1:0 1:2 1:4 2:0 2:2 2:4 3:1 3:2'],
    ['major-scale-e-open', '0:0 0:2 0:4 1:0 1:2 1:4 2:1 2:2'],
    ['natural-minor-scale-a-open', '1:0 1:2 1:3 2:0 2:2 2:3 3:0 3:2'],
    ['natural-minor-scale-e-open', '0:0 0:2 0:3 1:0 1:2 1:3 2:0 2:2'],
    ['natural-minor-scale-d-open', '2:0 2:2 2:3 3:0 3:2 3:3 4:1 4:3'],
    [
      'natural-minor-scale-a-pos5-two-octaves',
      '0:5 0:7 0:8 1:5 1:7 1:8 2:5 2:7 3:4 3:5 3:7 4:5 4:6 4:8 5:5',
    ],
  ])('%s', (key, ascending) => {
    const expected = list(ascending);

    expect(notesOf(key)).toEqual([...expected, ...[...expected].reverse().slice(1)]);
  });

  it('C major in thirds', () => {
    expect(notesOf('major-scale-c-open-thirds')).toEqual(
      list('1:3 2:2 2:0 2:3 2:2 3:0 2:3 3:2 3:0 4:0 3:2 4:1 4:0 4:3 4:1')
    );
  });

  it('threes: first two and last two groups, ending on the low A', () => {
    const notes = notesOf('minor-pentatonic-a-box1-threes');

    expect(notes).toHaveLength(60);
    expect(notes.slice(0, 6)).toEqual(list('0:5 0:8 1:5 0:8 1:5 1:7'));
    expect(notes.slice(-6)).toEqual(list('1:7 1:5 0:8 1:5 0:8 0:5'));
    expect(notes.at(-1)).toBe('0:5');
  });
});

describe('triads and chord patterns', () => {
  it.each([
    ['c', '3:5', '4:5', '5:3'],
    ['g', '3:12', '4:12', '5:10'],
    ['d', '3:7', '4:7', '5:5'],
    ['am', '3:2', '4:1', '5:0'],
    ['em', '3:9', '4:8', '5:7'],
    ['dm', '3:7', '4:6', '5:5'],
  ])('triad %s goes up and down twice and ends on the root', (chord, root, third, fifth) => {
    const cycle = [root, third, fifth, third];

    expect(notesOf(`triad-arpeggio-${chord}-root-gbe`)).toEqual([...cycle, ...cycle, root]);
  });

  it.each([
    ['em', '0:0 3:0 4:0 5:0 4:0 3:0'],
    ['am', '1:0 3:2 4:1 5:0 4:1 3:2'],
    ['c', '1:3 3:0 4:1 5:0 4:1 3:0'],
    ['g', '0:3 3:0 4:0 5:3 4:0 3:0'],
    ['d', '2:0 3:2 4:3 5:2 4:3 3:2'],
  ])('pattern %s', (chord, bar) => {
    expect(notesOf(`arpeggio-pattern-${chord}-bass-32123`)).toEqual([...list(bar), ...list(bar)]);
  });
});

describe('spiders, first two bars', () => {
  // Each entry is one string's four frets, in playing order.
  it.each([
    ['spider-1234-pos5-up-down', ['0: 5 6 7 8', '1: 5 6 7 8', '2: 5 6 7 8', '3: 5 6 7 8']],
    ['spider-1234-pos1-up-down', ['0: 1 2 3 4', '1: 1 2 3 4', '2: 1 2 3 4', '3: 1 2 3 4']],
    ['spider-1324-pos5', ['0: 5 7 6 8', '1: 5 7 6 8', '2: 5 7 6 8', '3: 5 7 6 8']],
    ['spider-1423-pos5', ['0: 5 8 6 7', '1: 5 8 6 7', '2: 5 8 6 7', '3: 5 8 6 7']],
    ['spider-4321-pos5', ['0: 8 7 6 5', '1: 8 7 6 5', '2: 8 7 6 5', '3: 8 7 6 5']],
    ['spider-1243-pos5', ['0: 5 6 8 7', '1: 5 6 8 7', '2: 5 6 8 7', '3: 5 6 8 7']],
    ['spider-1234-pos5-string-skipping', ['0: 5 6 7 8', '2: 5 6 7 8', '1: 5 6 7 8', '3: 5 6 7 8']],
    ['spider-1234-position-shift', ['0: 1 2 3 4', '1: 2 3 4 5', '2: 3 4 5 6', '3: 4 5 6 7']],
  ])('%s', (key, strings) => {
    const expected = strings.flatMap((entry) => {
      const [string, ...frets] = entry.split(' ');
      return frets.map((fret) => `${string}${fret}`);
    });

    expect(notesOf(key).slice(0, 16)).toEqual(expected);
  });
});
