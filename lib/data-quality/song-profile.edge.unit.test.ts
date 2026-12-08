import { CRITICAL_CAP, scoreCollection } from './score';
import { songQualityProfile } from './song-profile';
import type { SongQualityRecord } from './song-quality-record';

const NOW = new Date('2026-12-06T12:00:00Z');

const song = (over: Partial<SongQualityRecord> = {}): SongQualityRecord => ({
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
  ...over,
});

const EMPTY: SongQualityRecord = song({
  title: '',
  author: null,
  level: null,
  key: null,
  chords: null,
  spotify_link_url: null,
  ultimate_guitar_link: null,
  tempo: null,
  strumming_pattern: null,
  category: null,
});

const failedIds = (s: SongQualityRecord, others: SongQualityRecord[] = []) =>
  scoreCollection(songQualityProfile, [s, ...others], NOW).records.find((r) => r.id === s.id)!
    .failedRuleIds;

describe('song profile: tempo boundaries', () => {
  it.each([
    [null, true],
    [0, true],
    [-5, true],
    [19, true],
    [19.99, true],
    [20, false],
    [150, false],
    [300, false],
    [300.01, true],
    [301, true],
    [Number.NaN, true],
    [Number.POSITIVE_INFINITY, true],
  ])('tempo %p fails song.tempo: %s', (tempo, fails) => {
    expect(failedIds(song({ tempo })).includes('song.tempo')).toBe(fails);
  });
});

describe('song profile: empty and missing values', () => {
  it('scores a song with nothing filled in between 0 and the critical cap, without NaN', () => {
    const [result] = scoreCollection(songQualityProfile, [EMPTY], NOW).records;
    expect(Number.isNaN(result.score)).toBe(false);
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(CRITICAL_CAP);
    expect(result.hasCriticalFailure).toBe(true);
    expect(result.failedRuleIds[0]).toBe('song.title');
  });

  it('does not flag links, chord format or stale draft rules that do not apply to an empty song', () => {
    const ids = failedIds(EMPTY);
    for (const id of [
      'song.links-valid',
      'song.chords-format',
      'song.chords-verified',
      'song.stale-draft',
      'song.genre-canonical',
    ]) {
      expect(ids).not.toContain(id);
    }
  });

  it('counts chords in the lyrics as chords, and a blank chords field as none', () => {
    expect(failedIds(song({ chords: '  ', lyrics_with_chords: '[C]Hello' }))).not.toContain(
      'song.chords'
    );
    expect(failedIds(song({ chords: '  ', lyrics_with_chords: '  ' }))).toContain('song.chords');
  });

  it('accepts either a Spotify or a YouTube link as a listen link, and not an empty string', () => {
    expect(
      failedIds(song({ spotify_link_url: null, youtube_url: 'https://youtu.be/x' }))
    ).not.toContain('song.listen-link');
    expect(failedIds(song({ spotify_link_url: '', youtube_url: '  ' }))).toContain(
      'song.listen-link'
    );
  });

  it('does not count a tab link as a listen link', () => {
    expect(failedIds(song({ spotify_link_url: null, youtube_url: null }))).toContain(
      'song.listen-link'
    );
  });

  it('fails the level rule for an empty level string', () => {
    expect(failedIds(song({ level: '' as never }))).toContain('song.level');
  });
});

describe('song profile: malformed input', () => {
  it.each(['pop', 'POP', ' Pop', 'Pop ', 'pop/rock', 'Shoegaze', '😀'])(
    'category %p is a genre problem only when it is not spelled canonically',
    (category) => {
      const ids = failedIds(song({ category }));
      expect(ids.includes('song.genre-canonical')).toBe(category !== ' Pop' && category !== 'Pop ');
      expect(ids).not.toContain('song.genre');
    }
  );

  it('fails a category made of spaces as missing, not as non-canonical', () => {
    const ids = failedIds(song({ category: '   ' }));
    expect(ids).toContain('song.genre');
    expect(ids).not.toContain('song.genre-canonical');
  });

  it('flags a 10 000 character title as fine and a 10 000 character chord list as unclean', () => {
    expect(failedIds(song({ title: 'a'.repeat(10_000) }))).not.toContain('song.title');
    expect(failedIds(song({ chords: 'Am '.repeat(3_400) }))).toContain('song.chords-format');
  });

  it.each(['  Wonderwall  ', 'Żółć', '😀 Song'])('accepts the title %p', (title) => {
    expect(failedIds(song({ title }))).not.toContain('song.title');
  });
});

describe('song profile: recording agreement', () => {
  const marks = ['error', 'ok', 'explained', null] as const;

  it.each(marks)('key mark %p fails song.key-recording only when it is "error"', (mark) => {
    const ids = failedIds(
      song({ recording: { key: mark, tempo: null, chords: null, duration: null } as never })
    );
    expect(ids.includes('song.key-recording')).toBe(mark === 'error');
  });

  it('does not apply when there is no recording information at all', () => {
    for (const recording of [null, undefined]) {
      const ids = failedIds(song({ recording }));
      expect(ids.filter((id) => id.endsWith('-recording'))).toEqual([]);
    }
  });

  it('does not offer a form field to fix a duration that disagrees', () => {
    const rule = songQualityProfile.rules.find((r) => r.id === 'song.duration-recording');
    expect(rule?.fixField).toBeUndefined();
    expect(songQualityProfile.rules.find((r) => r.id === 'song.key-recording')?.fixField).toBe(
      'key'
    );
  });
});

describe('song profile: duplicates and order', () => {
  it('flags both copies of a duplicate and neither of two different songs', () => {
    const a = song({ id: 'a', title: 'Hello (Live)' });
    const b = song({ id: 'b', title: 'hello' });
    const c = song({ id: 'c', title: 'Goodbye' });
    expect(failedIds(a, [b, c])).toContain('song.unique');
    expect(failedIds(b, [a, c])).toContain('song.unique');
    expect(failedIds(c, [a, b])).not.toContain('song.unique');
  });

  it('does not call a song a duplicate of itself listed once', () => {
    expect(failedIds(song())).not.toContain('song.unique');
  });

  it('gives the same score whatever order the songs are listed in', () => {
    const songs = [song({ id: 'a' }), song({ id: 'b', title: '' }), song({ id: 'c', tempo: 5 })];
    const score = (list: SongQualityRecord[]) =>
      Object.fromEntries(
        scoreCollection(songQualityProfile, list, NOW).records.map((r) => [r.id, r.score])
      );
    expect(score([...songs].reverse())).toEqual(score(songs));
  });

  it('sorts the worst song first and keeps the input list untouched', () => {
    const songs = Object.freeze([
      song({ id: 'good' }),
      song({ id: 'bad', title: '' }),
    ]) as SongQualityRecord[];
    expect(scoreCollection(songQualityProfile, songs, NOW).records.map((r) => r.id)).toEqual([
      'bad',
      'good',
    ]);
  });

  it('puts the critical failure before heavier ordinary ones in a song’s failed list', () => {
    const ids = failedIds(song({ title: '', author: null, level: null }));
    expect(ids[0]).toBe('song.title');
  });
});

describe('song profile: stale drafts', () => {
  it.each([
    [false, '2020-01-01T00:00:00Z', false],
    [true, '2026-11-20T00:00:00Z', false],
    [true, '2026-11-06T12:00:00Z', false],
    [true, '2026-11-06T11:59:59Z', true],
    [true, 'not a date', true],
  ])('is_draft=%s created %s is stale: %s', (is_draft, created_at, expected) => {
    expect(failedIds(song({ is_draft, created_at })).includes('song.stale-draft')).toBe(expected);
  });
});
