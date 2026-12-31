import { buildSongCard, type SongCard } from './song-card';
import {
  BACKING_DEFAULT_RATE,
  BACKING_MIN_RATE,
  BACKING_RATE_STEP,
  chordNotes,
  nextStep,
  secondsAt,
} from './song-card-backing';
import { SLOTS_PER_BAR } from './song-card-clock';

function cardOf(bars: number, duration = bars * 2): SongCard {
  return buildSongCard({
    sourceUrl: null,
    analysedOn: null,
    duration,
    grid: {
      bpm: 120,
      beats_per_bar: 4,
      beats_s: [],
      downbeats_s: Array.from({ length: bars }, (_, i) => i * 2),
    },
    key: null,
    chords: [],
    rhythm: [],
    capo: null,
    segments: null,
  });
}

describe('chordNotes edge cases', () => {
  it.each(['x', '', ' ', '%', '|', '(G)', 'N.C.', 'n', '😀', 'Żółć'])(
    'plays nothing for the token %p that is not a chord',
    (token) => {
      expect(chordNotes(token)).toEqual([]);
    }
  );

  it.each([
    ['Cb', 'B'],
    ['E#', 'F'],
    ['B#', 'C'],
    ['Fb', 'E'],
    ['Bb', 'A#'],
    ['Db', 'C#'],
    ['H', 'B'],
  ])('plays the enharmonic spelling %s like %s', (spelled, plain) => {
    expect(chordNotes(spelled)).toEqual(chordNotes(plain));
  });

  it('plays a minor chord differently from the major with the same root', () => {
    expect(chordNotes('C#m')).not.toEqual(chordNotes('C#'));
    expect(chordNotes('C#m').length).toBeGreaterThan(0);
  });

  it('plays a slash chord with a bass note from its own shape', () => {
    expect(chordNotes('G/B').length).toBeGreaterThan(0);
    expect(chordNotes('G/B')).not.toEqual(chordNotes('G'));
  });

  it('keeps every note inside the guitar range, low E to a high fret', () => {
    for (const chord of ['C', 'Cmaj7', 'Csus4', 'Cm7', 'G/B', 'F#m', 'Bb', 'H7']) {
      for (const note of chordNotes(chord)) {
        expect(note).toBeGreaterThanOrEqual(40);
        expect(note).toBeLessThanOrEqual(64 + 17);
      }
    }
  });

  it('returns a fresh list each time so a caller cannot change the next answer', () => {
    const first = chordNotes('G');
    first.push(999);
    expect(chordNotes('G')).not.toContain(999);
  });
});

describe('nextStep edge cases', () => {
  const card = cardOf(4);

  it.each([
    ['slot 0', { bar: 0, slot: 0 }, { bar: 0, slot: 1 }],
    [
      'the second last slot',
      { bar: 2, slot: SLOTS_PER_BAR - 2 },
      { bar: 2, slot: SLOTS_PER_BAR - 1 },
    ],
    ['the last slot of the first bar', { bar: 0, slot: SLOTS_PER_BAR - 1 }, { bar: 1, slot: 0 }],
  ])('moves on from %s', (_name, from, expected) => {
    expect(nextStep(card, from, null)).toEqual(expected);
  });

  it('ends after the last slot of the last bar', () => {
    expect(nextStep(card, { bar: 3, slot: 15 }, null)).toBeNull();
  });

  it('ends a one-bar song after one bar', () => {
    expect(nextStep(cardOf(1), { bar: 0, slot: 15 }, null)).toBeNull();
  });

  it('ends a card without bars', () => {
    expect(nextStep(cardOf(0), { bar: 0, slot: 15 }, null)).toBeNull();
  });

  it('repeats a loop of one bar forever', () => {
    const loop = { firstBar: 1, lastBar: 1 };
    expect(nextStep(card, { bar: 1, slot: 15 }, loop)).toEqual({ bar: 1, slot: 0 });
  });

  it('wraps a multi-bar loop only after its last bar, not the last bar of the song', () => {
    const loop = { firstBar: 1, lastBar: 2 };
    expect(nextStep(card, { bar: 1, slot: 15 }, loop)).toEqual({ bar: 2, slot: 0 });
    expect(nextStep(card, { bar: 2, slot: 15 }, loop)).toEqual({ bar: 1, slot: 0 });
  });

  it('jumps into the loop from a bar before it', () => {
    expect(nextStep(card, { bar: 0, slot: 15 }, { firstBar: 2, lastBar: 3 })).toEqual({
      bar: 2,
      slot: 0,
    });
  });

  it('wraps a loop that ends on the last bar of the song instead of stopping', () => {
    expect(nextStep(card, { bar: 3, slot: 15 }, { firstBar: 2, lastBar: 3 })).toEqual({
      bar: 2,
      slot: 0,
    });
  });

  it('stops at the end of the song when the loop claims bars past it', () => {
    expect(nextStep(card, { bar: 3, slot: 15 }, { firstBar: 0, lastBar: 99 })).toBeNull();
  });

  it('visits every sixteenth of a 500-bar song exactly once', () => {
    const long = cardOf(500);
    let step: ReturnType<typeof nextStep> = { bar: 0, slot: 0 };
    let count = 1;
    while ((step = nextStep(long, step, null))) count += 1;
    expect(count).toBe(500 * SLOTS_PER_BAR);
  });

  it('does not change the step it was given', () => {
    const step = Object.freeze({ bar: 0, slot: 3 });
    expect(nextStep(card, step, null)).toEqual({ bar: 0, slot: 4 });
    expect(step).toEqual({ bar: 0, slot: 3 });
  });
});

describe('secondsAt edge cases', () => {
  const card = cardOf(4);

  it.each([
    ['the first sixteenth of the song', { bar: 0, slot: 0 }, 0],
    ['the middle of a bar', { bar: 1, slot: 8 }, 3],
    ['the last sixteenth of a bar', { bar: 1, slot: 15 }, 3.875],
    ['the last sixteenth of the song', { bar: 3, slot: 15 }, 7.875],
  ])('is %s', (_name, step, seconds) => {
    expect(secondsAt(card, step)).toBeCloseTo(seconds, 6);
  });

  it.each([
    ['below 0', -1],
    ['past the end', 4],
    ['far past the end', 1e6],
  ])('is the end of the recording for a bar %s', (_name, bar) => {
    expect(secondsAt(card, { bar, slot: 0 })).toBe(8);
  });

  it('is the duration of a card without bars', () => {
    expect(secondsAt(cardOf(0, 5), { bar: 0, slot: 0 })).toBe(5);
  });

  it('never goes back as the backing steps forward', () => {
    let last = -1;
    let step: ReturnType<typeof nextStep> = { bar: 0, slot: 0 };
    while (step) {
      const seconds = secondsAt(card, step);
      expect(seconds).toBeGreaterThan(last);
      last = seconds;
      step = nextStep(card, step, null);
    }
  });

  it('stays inside the last bar for a long last bar when the duration is longer than the grid', () => {
    const long = cardOf(2, 100);
    expect(secondsAt(long, { bar: 1, slot: 8 })).toBe(51);
  });
});

describe('backing rate constants', () => {
  it('keeps the default on the step ladder between the minimum and 100%', () => {
    expect(BACKING_DEFAULT_RATE).toBeGreaterThanOrEqual(BACKING_MIN_RATE);
    expect(BACKING_DEFAULT_RATE).toBeLessThanOrEqual(1);
    const steps = (BACKING_DEFAULT_RATE - BACKING_MIN_RATE) / BACKING_RATE_STEP;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-9);
  });
});

describe('chordNotes triads of chords without a shape', () => {
  const intervals = (chord: string) => {
    const [root, ...rest] = chordNotes(chord);
    return rest.map((note) => note - root);
  };

  it.each(['Cdim', 'C°', 'Cdim7', 'Co', 'F#dim'])('plays %s diminished', (chord) => {
    expect(intervals(chord)).toEqual([3, 6, 12]);
  });
});
