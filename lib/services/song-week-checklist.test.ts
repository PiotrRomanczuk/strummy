import { EMPTY_REVIEW } from '@/lib/music-theory/song-card-review';
import { CARD_ANALYSIS_ROW, CARD_PARTS } from '@/lib/music-theory/song-card.fixture';
import { songCardFromRows } from '@/lib/services/song-card-queries';
import { reviewFromRow } from '@/lib/services/song-card-review';
import { songReadiness, type SongReadinessInput } from './song-week-checklist';

const card = songCardFromRows(CARD_ANALYSIS_ROW, {
  recording_url: CARD_ANALYSIS_ROW.source_url,
  parts: CARD_PARTS,
  bass_bars: CARD_PARTS.map(() => null),
});
const groups = [...new Set(card?.parts.map((part) => part.group) ?? [])];

const EMPTY: SongReadinessInput = {
  card: null,
  review: EMPTY_REVIEW,
  lyricsWithChords: null,
  tabLink: null,
  tabNotation: '  ',
  note: '',
  exerciseCount: 0,
};

const COMPLETE: SongReadinessInput = {
  card,
  review: { approvedGroups: groups, strums: { [groups[0]]: 'd.u.d.u.d.u.d.u.' }, chordEdits: {} },
  lyricsWithChords: '[Am] la',
  tabLink: 'https://tabs.example/1',
  tabNotation: null,
  note: 'Slowly first',
  exerciseCount: 1,
};

const doneKeys = (input: SongReadinessInput) =>
  songReadiness(input)
    .filter((item) => item.isDone)
    .map((item) => item.key);

describe('songReadiness', () => {
  it('has seven items, none done for an empty song (blank text does not count)', () => {
    expect(songReadiness(EMPTY)).toHaveLength(7);
    expect(doneKeys(EMPTY)).toEqual([]);
  });

  it('has every item done for a fully prepared song', () => {
    expect(card?.parts.length).toBeGreaterThan(1);
    expect(doneKeys(COMPLETE)).toHaveLength(7);
  });

  it('does not count chords until every group of parts is approved', () => {
    const review = { ...COMPLETE.review, approvedGroups: groups.slice(1) };
    expect(doneKeys({ ...COMPLETE, review })).not.toContain('chords');
  });

  it('does not count chords on a card without parts', () => {
    const bare = songCardFromRows(CARD_ANALYSIS_ROW, null);
    expect(doneKeys({ ...COMPLETE, card: bare })).not.toContain('chords');
  });

  it('ignores a review of another recording', () => {
    const review = reviewFromRow(
      {
        recording_url: 'https://www.youtube.com/watch?v=AAAAAAAAAAA',
        approved_groups: groups,
        strums: COMPLETE.review.strums,
        chord_edits: {},
      },
      card?.youtubeId ?? null
    );
    expect(doneKeys({ ...COMPLETE, review })).not.toEqual(expect.arrayContaining(['chords']));
    expect(doneKeys({ ...COMPLETE, review })).not.toContain('strum');
  });

  it.each([
    ['lyrics', { lyricsWithChords: null }],
    ['note', { note: null }],
    ['exercise', { exerciseCount: 0 }],
    ['tab', { tabLink: null }],
  ] as const)('leaves only %s undone', (key, change) => {
    expect(doneKeys({ ...COMPLETE, ...change })).not.toContain(key);
    expect(doneKeys({ ...COMPLETE, ...change })).toHaveLength(6);
  });

  it('accepts a written tab instead of a link', () => {
    expect(doneKeys({ ...COMPLETE, tabLink: null, tabNotation: 'e|--0--|' })).toContain('tab');
  });
});
