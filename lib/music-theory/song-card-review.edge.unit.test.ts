import { songCardFromRows } from '@/lib/services/song-card-queries';

import type { SongCard } from './song-card';
import {
  applyReviewPatch,
  codeFromMarks,
  EMPTY_REVIEW,
  isApproved,
  marksFromCode,
  nextChordFor,
  nextMark,
  partOfBar,
  strumOfBar,
  type CardReview,
} from './song-card-review';
import type { StrumMark } from './song-card-clock';
import { CARD_ANALYSIS_ROW, CARD_SEGMENTS_ROW } from './song-card.fixture';

const card = songCardFromRows(CARD_ANALYSIS_ROW, CARD_SEGMENTS_ROW) as SongCard;

const frozen = (review: CardReview): CardReview =>
  Object.freeze({
    approvedGroups: Object.freeze([...review.approvedGroups]) as string[],
    strums: Object.freeze({ ...review.strums }),
    chordEdits: Object.freeze({ ...review.chordEdits }),
  });

describe('marksFromCode / codeFromMarks edge cases', () => {
  it('reads an empty code as no marks and no marks as an empty code', () => {
    expect(marksFromCode('')).toEqual([]);
    expect(codeFromMarks([])).toBe('');
  });

  it.each(['D', 'U', 'M', '?', '-', ' ', 'ą', '😀'])('reads unknown mark %p as a rest', (c) => {
    expect(marksFromCode(c)).toEqual([null]);
  });

  it('keeps the length of a code that is not 16 marks', () => {
    expect(marksFromCode('d'.repeat(17))).toHaveLength(17);
    expect(marksFromCode('d')).toEqual(['down']);
  });

  it('round-trips every valid code', () => {
    for (const code of [
      'dddddddddddddddd',
      'uuuuuuuuuuuuuuuu',
      'mmmmmmmmmmmmmmmm',
      '................',
    ]) {
      expect(codeFromMarks(marksFromCode(code))).toBe(code);
    }
  });

  it('writes an unknown code back as rests', () => {
    expect(codeFromMarks(marksFromCode('dxu'))).toBe('d.u');
  });
});

describe('nextMark edge cases', () => {
  it('returns to the start after four clicks', () => {
    const start: StrumMark[] = ['down', 'up', 'mute', null];
    for (const mark of start) {
      let current = mark;
      for (let i = 0; i < 4; i++) current = nextMark(current);
      expect(current).toBe(mark);
    }
  });
});

describe('partOfBar edge cases', () => {
  const verse = card.parts[1];
  const lastOfVerse = verse.firstBar + verse.bars - 1;

  it('includes the first and the last bar of a part and excludes the bar after it', () => {
    expect(partOfBar(card, verse.firstBar)).toBe(verse);
    expect(partOfBar(card, lastOfVerse)).toBe(verse);
    expect(partOfBar(card, lastOfVerse + 1)).not.toBe(verse);
  });

  it.each([-1, 9, 10_000, Number.NaN, Number.POSITIVE_INFINITY])(
    'finds no part for bar %p',
    (bar) => {
      expect(partOfBar(card, bar)).toBeNull();
    }
  );

  it('never matches a part with 0 bars', () => {
    const empty = { ...card, parts: [{ ...verse, bars: 0 }] };
    expect(partOfBar(empty, verse.firstBar)).toBeNull();
  });

  it('takes the first of two overlapping parts', () => {
    const twin = { ...verse, n: 99 };
    expect(partOfBar({ ...card, parts: [verse, twin] }, verse.firstBar)?.n).toBe(verse.n);
  });
});

describe('strumOfBar edge cases', () => {
  const verseBar = card.parts[1].firstBar;

  it('falls back to the analysis when the group strum is an empty string', () => {
    const review = { ...EMPTY_REVIEW, strums: { [card.parts[1].group]: '' } };
    expect(strumOfBar(card, review, verseBar)).toEqual(strumOfBar(card, EMPTY_REVIEW, verseBar));
  });

  it('ignores the strum of another group', () => {
    const review = { ...EMPTY_REVIEW, strums: { 'chorus:never': 'dddddddddddddddd' } };
    expect(strumOfBar(card, review, verseBar)).toEqual(strumOfBar(card, EMPTY_REVIEW, verseBar));
  });

  it('uses the analysis for a bar outside every part', () => {
    expect(strumOfBar(card, EMPTY_REVIEW, 500)).toEqual(strumOfBar(card, EMPTY_REVIEW, 0));
  });

  it('is null for a bar outside every part on a card without a strum', () => {
    expect(strumOfBar({ ...card, strum: null }, EMPTY_REVIEW, -5)).toBeNull();
  });

  it('uses the teacher strum on a card without parts only if its group exists, which it cannot', () => {
    const noParts = { ...card, parts: [] };
    const review = { ...EMPTY_REVIEW, strums: { 'verse:I': 'dddddddddddddddd' } };
    expect(strumOfBar(noParts, review, 0)).toEqual(strumOfBar(noParts, EMPTY_REVIEW, 0));
  });
});

describe('isApproved edge cases', () => {
  it('is false when only other groups are approved', () => {
    const review = { ...EMPTY_REVIEW, approvedGroups: ['chorus:x'] };
    expect(isApproved(review, card.parts[1])).toBe(false);
  });

  it('is false for every part of an empty review and true for no part at all', () => {
    expect(card.parts.some((part) => isApproved(EMPTY_REVIEW, part))).toBe(false);
    expect(isApproved(EMPTY_REVIEW, null)).toBe(true);
  });
});

describe('nextChordFor edge cases', () => {
  it('keeps the current chord when there are no chords', () => {
    expect(nextChordFor([], 'Am')).toBe('Am');
  });

  it('starts at the first chord when the current one is not in the list', () => {
    expect(nextChordFor(['C', 'G'], 'Zz')).toBe('C');
  });

  it('wraps from the last chord to the first', () => {
    expect(nextChordFor(['C', 'G', 'Am'], 'Am')).toBe('C');
  });

  it('returns the same chord for a list of one', () => {
    expect(nextChordFor(['C'], 'C')).toBe('C');
  });

  it('follows the first occurrence when the list repeats a chord', () => {
    expect(nextChordFor(['C', 'G', 'C', 'D'], 'C')).toBe('G');
  });
});

describe('applyReviewPatch edge cases', () => {
  it('does not mutate a frozen review for any patch', () => {
    const base = frozen({
      approvedGroups: ['a'],
      strums: { a: 'dddddddddddddddd' },
      chordEdits: { 1: 'C' },
    });
    expect(() => {
      applyReviewPatch(base, { kind: 'approve', group: 'b', isApproved: true });
      applyReviewPatch(base, { kind: 'approve', group: 'a', isApproved: false });
      applyReviewPatch(base, { kind: 'strum', group: 'a', code: null });
      applyReviewPatch(base, { kind: 'chord', bar: 1, chord: 'D' });
    }).not.toThrow();
    expect(base.approvedGroups).toEqual(['a']);
    expect(base.chordEdits).toEqual({ 1: 'C' });
  });

  it('withdrawing a group that was never approved changes nothing', () => {
    const out = applyReviewPatch(EMPTY_REVIEW, { kind: 'approve', group: 'x', isApproved: false });
    expect(out).toEqual(EMPTY_REVIEW);
  });

  it('keeps one entry when a group is approved twice and keeps the other groups', () => {
    let review = applyReviewPatch(EMPTY_REVIEW, { kind: 'approve', group: 'a', isApproved: true });
    review = applyReviewPatch(review, { kind: 'approve', group: 'b', isApproved: true });
    review = applyReviewPatch(review, { kind: 'approve', group: 'a', isApproved: true });
    expect([...review.approvedGroups].sort()).toEqual(['a', 'b']);
  });

  it('stores a chord edit on bar 0 and treats an empty chord or code as a clear', () => {
    const edited = applyReviewPatch(EMPTY_REVIEW, { kind: 'chord', bar: 0, chord: 'Em' });
    expect(edited.chordEdits).toEqual({ 0: 'Em' });
    expect(applyReviewPatch(edited, { kind: 'chord', bar: 0, chord: '' }).chordEdits).toEqual({});
    const strummed = applyReviewPatch(EMPTY_REVIEW, {
      kind: 'strum',
      group: 'g',
      code: 'dddddddddddddddd',
    });
    expect(applyReviewPatch(strummed, { kind: 'strum', group: 'g', code: '' }).strums).toEqual({});
  });

  it('replaces an existing edit instead of adding a second one', () => {
    const first = applyReviewPatch(EMPTY_REVIEW, { kind: 'chord', bar: 3, chord: 'C' });
    const second = applyReviewPatch(first, { kind: 'chord', bar: 3, chord: 'D' });
    expect(second.chordEdits).toEqual({ 3: 'D' });
  });

  it('keeps unrelated parts of the review when one part changes', () => {
    const review: CardReview = {
      approvedGroups: ['a'],
      strums: { a: 'dddddddddddddddd' },
      chordEdits: { 2: 'G' },
    };
    const out = applyReviewPatch(review, { kind: 'chord', bar: 7, chord: 'F' });
    expect(out.approvedGroups).toEqual(['a']);
    expect(out.strums).toEqual(review.strums);
    expect(out.chordEdits).toEqual({ 2: 'G', 7: 'F' });
  });

  it('clearing a strum that does not exist changes nothing', () => {
    expect(applyReviewPatch(EMPTY_REVIEW, { kind: 'strum', group: 'x', code: null })).toEqual(
      EMPTY_REVIEW
    );
  });

  it('handles group names with Polish letters, emoji and 10 000 characters', () => {
    const names = ['zażółć:gęślą', '🎸:I-V', 'g'.repeat(10_000)];
    let review = EMPTY_REVIEW;
    for (const group of names)
      review = applyReviewPatch(review, { kind: 'approve', group, isApproved: true });
    expect(review.approvedGroups).toEqual(names);
  });

  it('stores a group called __proto__ as an ordinary key', () => {
    const out = applyReviewPatch(EMPTY_REVIEW, {
      kind: 'strum',
      group: '__proto__',
      code: 'dddddddddddddddd',
    });
    expect(Object.keys(out.strums)).toEqual(['__proto__']);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
