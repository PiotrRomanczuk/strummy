import {
  SONG_QUALITY_COLUMNS,
  withChordReviewStatus,
  type SongRowWithReview,
} from './song-quality-record';

const row = (reviews: SongRowWithReview['song_analysis_sources']): SongRowWithReview => ({
  id: 's1',
  title: 'Wonderwall',
  author: 'Oasis',
  level: 'beginner',
  key: 'F#m',
  chords: 'Em7 G',
  lyrics_with_chords: null,
  spotify_link_url: null,
  youtube_url: null,
  ultimate_guitar_link: null,
  tempo: 87,
  strumming_pattern: null,
  category: null,
  is_draft: false,
  created_at: '2026-01-01T00:00:00Z',
  capo_fret: 0,
  duration_ms: null,
  song_analysis_sources: reviews,
});

describe('withChordReviewStatus edge cases', () => {
  it.each([
    ['agree', 'agree'],
    ['conflict', 'conflict'],
    ['check', 'check'],
    ['no_sheet', 'no_sheet'],
    ['no_audio', 'no_audio'],
    ['unreadable_sheet', 'unreadable_sheet'],
  ])('keeps the known status %s', (status, expected) => {
    expect(withChordReviewStatus(row([{ status }])).chord_review_status).toBe(expected);
  });

  it.each([
    ['null embed', null],
    ['an empty list', []],
    ['a null status', [{ status: null }]],
    ['an empty status', [{ status: '' }]],
    ['an unknown status', [{ status: 'maybe' }]],
    ['a status in the wrong case', [{ status: 'AGREE' }]],
    ['a padded status', [{ status: ' agree ' }]],
    ['a status with Polish letters', [{ status: 'zgodność' }]],
    ['a 10 000 character status', [{ status: 'a'.repeat(10_000) }]],
  ])('gives no status for %s', (_name, reviews) => {
    expect(withChordReviewStatus(row(reviews)).chord_review_status).toBeNull();
  });

  it('reads only the first review when there are several', () => {
    expect(
      withChordReviewStatus(row([{ status: 'conflict' }, { status: 'agree' }])).chord_review_status
    ).toBe('conflict');
    expect(
      withChordReviewStatus(row([{ status: 'maybe' }, { status: 'agree' }])).chord_review_status
    ).toBeNull();
  });

  it('drops the embedded rows and keeps every other column', () => {
    const out = withChordReviewStatus(row([{ status: 'agree' }]));
    expect('song_analysis_sources' in out).toBe(false);
    expect(out).toMatchObject({
      id: 's1',
      title: 'Wonderwall',
      tempo: 87,
      capo_fret: 0,
      duration_ms: null,
    });
  });

  it('does not change the row it was given', () => {
    const input = Object.freeze(row(Object.freeze([Object.freeze({ status: 'agree' })]) as never));
    expect(() => withChordReviewStatus(input)).not.toThrow();
    expect(input.song_analysis_sources).toHaveLength(1);
  });
});

describe('SONG_QUALITY_COLUMNS', () => {
  it('lists each column once and none of the embedded relation', () => {
    const columns = SONG_QUALITY_COLUMNS.split(',').map((c) => c.trim());
    expect(new Set(columns).size).toBe(columns.length);
    expect(columns).not.toContain('song_analysis_sources');
    expect(columns).toContain('id');
  });
});
