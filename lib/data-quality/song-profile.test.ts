import { scoreCollection } from './score';
import { songQualityProfile } from './song-profile';
import { withChordReviewStatus, type SongQualityRecord } from './song-quality-record';
import { normaliseSongText } from './song-checks';
import { suggestCanonicalGenre } from './song-genres';

const NOW = new Date('2026-10-21T12:00:00Z');

const song = (overrides: Partial<SongQualityRecord> = {}): SongQualityRecord => ({
  id: 's1',
  title: 'Wonderwall',
  author: 'Oasis',
  level: 'beginner',
  key: 'F#m',
  chords: 'Em7 G Dsus4 A7sus4',
  lyrics_with_chords: null,
  spotify_link_url: 'https://open.spotify.com/track/abc',
  youtube_url: null,
  ultimate_guitar_link: 'https://tabs.ultimate-guitar.com/tab/oasis/wonderwall',
  tempo: 87,
  strumming_pattern: 'D DU UDU',
  category: 'Britpop',
  is_draft: false,
  created_at: '2026-01-01T00:00:00Z',
  capo_fret: 0,
  duration_ms: null,
  ...overrides,
});

const failed = (s: SongQualityRecord, others: SongQualityRecord[] = []) =>
  scoreCollection(songQualityProfile, [s, ...others], NOW).records.find((r) => r.id === s.id)!;

describe('songQualityProfile', () => {
  it('gives a fully described song 100', () => {
    expect(failed(song()).score).toBe(100);
  });

  it.each(['RLS fixture song', 'E2E song 123', 'Nieznany riff Queen', 'Nie pamiętam', '???', '  '])(
    'treats "%s" as a junk title (critical)',
    (title) => {
      const result = failed(song({ title }));
      expect(result.failedRuleIds[0]).toBe('song.title');
      expect(result.score).toBeLessThanOrEqual(40);
    }
  );

  it.each(['Żółć', 'Unknown Pleasures', 'Test Drive', '1979', 'Łódź'])(
    'keeps the real title "%s"',
    (title) => {
      expect(failed(song({ title })).failedRuleIds).not.toContain('song.title');
    }
  );

  it('flags a YouTube link pasted into the Spotify field as critical', () => {
    const result = failed(song({ spotify_link_url: 'https://youtu.be/xyz' }));
    expect(result.failedRuleIds).toContain('song.links-valid');
    expect(result.hasCriticalFailure).toBe(true);
  });

  it('accepts tab links from sites other than Ultimate Guitar', () => {
    const s = song({ ultimate_guitar_link: 'https://spiewnik.wywrota.pl/koledy/lulajze-jezuniu' });
    expect(failed(s).failedRuleIds).not.toContain('song.links-valid');
  });

  it('accepts lyrics_with_chords instead of chords', () => {
    const s = song({ chords: null, lyrics_with_chords: '[G]Lulajże [D]Jezuniu' });
    expect(failed(s).failedRuleIds).not.toContain('song.chords');
  });

  describe('an exercise', () => {
    const exercise = (overrides: Partial<SongQualityRecord> = {}) =>
      song({
        title: 'Strojenie gitary',
        author: 'Strummy',
        category: 'Ćwiczenia',
        key: null,
        chords: null,
        spotify_link_url: null,
        ultimate_guitar_link: null,
        tempo: null,
        strumming_pattern: null,
        ...overrides,
      });

    it('is complete without what only a song has', () => {
      expect(failed(exercise())).toMatchObject({ score: 100, failedRuleIds: [] });
    });

    it('still needs a level, and chords that are a list when it has some', () => {
      expect(failed(exercise({ level: null })).failedRuleIds).toEqual(['song.level']);
      expect(failed(exercise({ chords: 'e|---3---|' })).failedRuleIds).toEqual([
        'song.chords-format',
      ]);
    });
  });

  it('does not ask for a recording of an entry marked as having none, and takes the rest as a song', () => {
    const tune = song({ category: 'Inne', spotify_link_url: null, strumming_pattern: null });
    expect(failed(tune).failedRuleIds).toEqual(['song.strumming']);
  });

  it('only checks genre spelling when a genre is set', () => {
    expect(failed(song({ category: null })).failedRuleIds).toEqual(['song.genre']);
    expect(failed(song({ category: 'Folk/Rock' })).failedRuleIds).toEqual(['song.genre-canonical']);
  });

  it('detects duplicates despite case, diacritics and "(Live)" tails', () => {
    const a = song({ id: 'a', title: 'Wonderwall' });
    const b = song({ id: 'b', title: 'WONDERWALL (Live)', author: 'oasis' });
    expect(failed(a, [b]).failedRuleIds).toContain('song.unique');
  });

  it('flags a draft older than 30 days but not a fresh one', () => {
    expect(failed(song({ is_draft: true })).failedRuleIds).toContain('song.stale-draft');
    const fresh = song({ is_draft: true, created_at: '2026-10-15T00:00:00Z' });
    expect(failed(fresh).failedRuleIds).not.toContain('song.stale-draft');
  });

  it('treats the old form default "C" as no key when the song has no chords', () => {
    const placeholder = song({ key: 'C', chords: null, lyrics_with_chords: null });
    expect(failed(placeholder).failedRuleIds).toContain('song.key');
    expect(failed(song({ key: 'C' })).failedRuleIds).not.toContain('song.key');
  });

  it('flags tablature or lyrics pasted into the chords list', () => {
    const tab = song({ chords: 'Capo: no capo\ne|---0---|\nB|---1---|' });
    expect(failed(tab).failedRuleIds).toContain('song.chords-format');
    expect(failed(song({ chords: 'Am, F, C, G' })).failedRuleIds).not.toContain(
      'song.chords-format'
    );
  });

  it('rejects an out-of-range tempo', () => {
    expect(failed(song({ tempo: 0 })).failedRuleIds).toContain('song.tempo');
  });

  it('fails a song whose chords conflict with the recording, only when there was a comparison', () => {
    expect(failed(song({ chord_review_status: 'conflict' })).failedRuleIds).toEqual([
      'song.chords-verified',
    ]);
    // "check": only song2logic analyze saw a difference — a hint, not a failure.
    for (const status of ['agree', 'check', 'no_audio', null] as const) {
      expect(failed(song({ chord_review_status: status })).score).toBe(100);
    }
    const noChords = song({
      chords: null,
      chord_review_status: 'conflict',
      lyrics_with_chords: 'x',
    });
    expect(failed(noChords).failedRuleIds).not.toContain('song.chords-verified');
  });
});

describe('withChordReviewStatus', () => {
  const { chord_review_status: _omitted, ...row } = song();

  it('flattens the embedded chord-compare row to its status', () => {
    const record = withChordReviewStatus({
      ...row,
      song_analysis_sources: [{ status: 'conflict' }],
    });
    expect(record).toEqual({ ...row, chord_review_status: 'conflict' });
  });

  it.each([[[]], [null], [[{ status: 'maybe' }]]])('gives no status for %j', (reviews) => {
    const record = withChordReviewStatus({ ...row, song_analysis_sources: reviews });
    expect(record.chord_review_status).toBeNull();
  });
});

describe('agreement with the recording', () => {
  const marks = { tempo: 'ok', key: 'error', duration: null, chords: 'explained' } as const;

  it('fails only a field that disagrees with the recording unexplained', () => {
    const ids = failed(song({ recording: marks })).failedRuleIds;
    expect(ids).toContain('song.key-recording');
    expect(ids).not.toContain('song.tempo-recording');
    expect(ids).not.toContain('song.chords-recording');
  });

  it('does not apply without an analysis or to a field the recording does not settle', () => {
    const quality = scoreCollection(songQualityProfile, [song({ recording: null })], NOW);
    expect(quality.fixQueue.map((rule) => rule.ruleId)).not.toContain('song.key-recording');
    const summary = scoreCollection(songQualityProfile, [song({ recording: marks })], NOW).fixQueue;
    expect(summary.find((rule) => rule.ruleId === 'song.duration-recording')).toBeUndefined();
  });
});

describe('normaliseSongText', () => {
  it('strips diacritics, brackets, punctuation and a leading "the"', () => {
    expect(normaliseSongText('The Kolędy: Lulajże (2011 Remaster)')).toBe('koledy lulajze');
    expect(normaliseSongText('Hey Jude - Remastered 2015')).toBe('hey jude');
  });
});

describe('suggestCanonicalGenre', () => {
  it('maps aliases and casing to the canonical spelling', () => {
    expect(suggestCanonicalGenre('folk/rock')).toBe('Folk Rock');
    expect(suggestCanonicalGenre('classic rock')).toBe('Classic Rock');
    expect(suggestCanonicalGenre('Shoegaze')).toBeNull();
    expect(suggestCanonicalGenre('punk rock')).toBe('Punk Rock');
    expect(suggestCanonicalGenre('Thrash Metal')).toBe('Metal');
  });
});
