import { songCardFromRows } from '@/lib/services/song-card-queries';
import type { SongCard } from '@/lib/music-theory/song-card';
import { CARD_ANALYSIS_ROW, CARD_SEGMENTS_ROW } from '@/lib/music-theory/song-card.fixture';

import {
  cardLink,
  exerciseLink,
  nearestRate,
  parseCardStart,
  practiceRates,
  type CardStart,
} from './song-card-link.helpers';

const card = songCardFromRows(CARD_ANALYSIS_ROW, CARD_SEGMENTS_ROW) as SongCard;
const start = (over: Partial<CardStart> = {}): CardStart => ({
  part: null,
  isLooping: false,
  rate: 1,
  source: 'recording',
  ...over,
});

describe('parseCardStart edge cases', () => {
  it('gives the defaults for no parameters, with or without a card', () => {
    expect(parseCardStart({}, card)).toEqual(start());
    expect(parseCardStart({}, null)).toEqual(start());
  });

  it.each([
    ['empty', ''],
    ['zero', '0'],
    ['negative', '-1'],
    ['a number no part has', '99'],
    ['text', 'verse'],
    ['NaN', 'NaN'],
    ['a fraction', '1.5'],
  ])('finds no part for part=%s', (_name, value) => {
    expect(parseCardStart({ part: value, loop: '1' }, card)).toEqual(start());
  });

  it('finds the first and the last part by number', () => {
    expect(parseCardStart({ part: '1' }, card).part).toBe(0);
    expect(parseCardStart({ part: String(card.parts.length) }, card).part).toBe(
      card.parts.length - 1
    );
  });

  it('asks for no part when the card is null, even with loop=1', () => {
    expect(parseCardStart({ part: '2', loop: '1' }, null)).toEqual(start());
  });

  it('takes the first value when a parameter is given twice', () => {
    expect(
      parseCardStart(
        {
          part: ['2', '3'],
          loop: ['1', '0'],
          tempo: ['60', '90'],
          source: ['backing', 'recording'],
        },
        card
      )
    ).toEqual(start({ part: 1, isLooping: true, rate: 0.6, source: 'backing' }));
  });

  it('reads an empty list of values as missing', () => {
    expect(parseCardStart({ part: [], tempo: [], source: [] }, card)).toEqual(start());
  });

  it.each([
    ['one below the minimum', '39', 1],
    ['the minimum', '40', 0.4],
    ['a middle value', '75', 0.75],
    ['the maximum', '100', 1],
    ['one above the maximum', '101', 1],
    ['a fraction', '45.5', 1],
    ['text', 'abc', 1],
    ['empty', '', 1],
    ['negative', '-50', 1],
    ['infinity', 'Infinity', 1],
    ['a 10 000 character string', '9'.repeat(10_000), 1],
  ])('tempo %s', (_name, tempo, expected) => {
    expect(parseCardStart({ tempo }, card).rate).toBe(expected);
  });

  it.each(['0', 'true', '01', ' 1', 'yes', ''])('does not loop for loop=%p', (loop) => {
    expect(parseCardStart({ part: '2', loop }, card).isLooping).toBe(false);
  });

  it.each(['Backing', 'BACKING', ' backing', 'backing ', 'recording', 'x', ''])(
    'plays the recording for source=%p',
    (source) => {
      expect(parseCardStart({ source }, card).source).toBe('recording');
    }
  );

  it('does not read other parameters and does not mutate the params', () => {
    const params = Object.freeze({ part: '2', unknown: 'x' });
    expect(parseCardStart(params, card).part).toBe(1);
  });
});

describe('cardLink edge cases', () => {
  it('is the bare path for the defaults', () => {
    expect(cardLink('/dashboard/songs/1', card, start())).toBe('/dashboard/songs/1');
  });

  it('leaves out a part index that does not exist, and the loop with it', () => {
    expect(cardLink('/p', card, start({ part: 99, isLooping: true }))).toBe('/p');
    expect(cardLink('/p', card, start({ part: -1, isLooping: true }))).toBe('/p');
  });

  it('leaves out the loop when there is no part', () => {
    expect(cardLink('/p', card, start({ isLooping: true }))).toBe('/p');
  });

  it.each([
    [0.4, 'tempo=40'],
    [0.45, 'tempo=45'],
    [0.455, 'tempo=46'],
    [0.5, 'tempo=50'],
  ])('writes rate %p as %s', (rate, expected) => {
    expect(cardLink('/p', card, start({ rate }))).toBe(`/p?${expected}`);
  });

  it('puts the parameters in a stable order', () => {
    expect(
      cardLink('/p', card, start({ part: 1, isLooping: true, rate: 0.5, source: 'backing' }))
    ).toBe(`/p?part=${card.parts[1].n}&loop=1&tempo=50&source=backing`);
  });

  it('reads back what it wrote, for every part, with and without a loop', () => {
    for (const [index, p] of card.parts.entries()) {
      for (const isLooping of [true, false]) {
        const link = cardLink('/p', card, start({ part: index, isLooping, rate: 0.6 }));
        const params = Object.fromEntries(new URL(link, 'https://example.com').searchParams);
        expect(parseCardStart(params, card)).toEqual(start({ part: index, isLooping, rate: 0.6 }));
        expect(p.n).toBeGreaterThan(0);
      }
    }
  });
});

describe('exerciseLink edge cases', () => {
  it('omits the tempo at 100% and writes the minimum', () => {
    expect(exerciseLink('/p', { partN: 2, tempoPercent: 100, source: 'recording' })).toBe(
      '/p?part=2&loop=1'
    );
    expect(exerciseLink('/p', { partN: 2, tempoPercent: 40, source: 'recording' })).toBe(
      '/p?part=2&loop=1&tempo=40'
    );
  });

  it('writes a backing exercise with all parameters', () => {
    expect(exerciseLink('/p', { partN: 1, tempoPercent: 70, source: 'backing' })).toBe(
      '/p?part=1&loop=1&tempo=70&source=backing'
    );
  });

  it('is read back as the same part in a loop at the same tempo for every part', () => {
    for (const [index, p] of card.parts.entries()) {
      const link = exerciseLink('/p', { partN: p.n, tempoPercent: 55, source: 'backing' });
      const params = Object.fromEntries(new URL(link, 'https://example.com').searchParams);
      expect(parseCardStart(params, card)).toEqual(
        start({ part: index, isLooping: true, rate: 0.55, source: 'backing' })
      );
    }
  });
});

describe('practiceRates edge cases', () => {
  it('is only 1 for no speeds, for one speed of 1 and for speeds that are all unusable', () => {
    expect(practiceRates([])).toEqual([1]);
    expect(practiceRates([1])).toEqual([1]);
    expect(practiceRates([0.25, 0.1, 2, 4, -1, Number.NaN])).toEqual([1]);
  });

  it.each([
    [0.5, true],
    [0.49, false],
    [1, true],
    [1.01, false],
  ])('speed %p is usable: %s', (rate, isUsable) => {
    expect(practiceRates([rate]).includes(rate)).toBe(isUsable);
  });

  it('sorts speeds and removes duplicates', () => {
    expect(practiceRates([1, 0.75, 0.75, 0.5, 1])).toEqual([0.5, 0.75, 1]);
  });

  it('keeps exactly five usable speeds as they are, and cuts six fine steps to the ladder', () => {
    expect(practiceRates([0.5, 0.6, 0.7, 0.8, 0.9])).toEqual([0.5, 0.6, 0.7, 0.8, 0.9, 1]);
    expect(practiceRates([0.5, 0.55, 0.6, 0.65, 0.7, 0.75])).toEqual([0.5, 0.6, 0.75, 1]);
  });

  it('does not mutate the list it was given', () => {
    const rates = Object.freeze([1, 0.5]) as number[];
    expect(practiceRates(rates)).toEqual([0.5, 1]);
  });
});

describe('nearestRate edge cases', () => {
  it.each([
    ['no speeds', [], 0.7, 1],
    ['a wish below the slowest', [0.5, 1], 0.2, 0.5],
    ['a wish above the fastest', [0.5, 1], 5, 1],
    ['a wish exactly on a speed', [0.5, 0.75, 1], 0.75, 0.75],
    ['a wish just below a speed', [0.5, 0.75, 1], 0.7499, 0.5],
    ['NaN', [0.5, 1], Number.NaN, 0.5],
    ['a negative wish', [0.5, 1], -1, 0.5],
    ['one speed', [1], 0.5, 1],
  ])('%s', (_name, rates, wanted, expected) => {
    expect(nearestRate(rates, wanted)).toBe(expected);
  });
});
