import type { RuleContext } from './quality.types';
import {
  chordsListIsClean,
  chordsMatchRecording,
  draftIsFresh,
  DRAFT_MAX_AGE_DAYS,
  hasChordReview,
  hasRealKey,
  hasText,
  isUnique,
  JUNK_TITLE,
  linksAreValid,
  normaliseSongText,
  songIdentityOf,
} from './song-checks';
import type { SongQualityRecord } from './song-quality-record';

const NOW = new Date('2026-12-06T12:00:00Z');
const DAY = 86_400_000;

const song = (over: Partial<SongQualityRecord> = {}): SongQualityRecord => ({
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
  ...over,
});

const ctx = (counts: [string, number][] = []): RuleContext => ({
  now: NOW,
  identityCounts: new Map(counts),
});

describe('hasText edge cases', () => {
  it.each([
    [null, false],
    ['', false],
    [' ', false],
    ['\n\t ', false],
    [' ', false],
    ['0', true],
    ['a', true],
    ['😀', true],
  ])('%p is %s', (value, expected) => {
    expect(hasText(value)).toBe(expected);
  });
});

describe('JUNK_TITLE edge cases', () => {
  it.each([
    'e2e',
    'E2E song',
    'rls test',
    'RLS Fixture',
    'Nieznany',
    'nie pamiętam',
    'fixture',
    'my fixture song',
    'test',
    'Test 12',
    'untitled',
    'Unknown 3',
    'bez tytułu',
    '',
    '   ',
    '...',
    '???',
    '--- ***',
    '🎸',
  ])('flags %p as junk', (title) => {
    expect(JUNK_TITLE.test(title.trim())).toBe(true);
  });

  it.each([
    'Test Drive',
    'Testament',
    'Unknown Pleasures',
    'e2e2',
    'Fix of Love',
    'Nieśmiertelni',
    '1979',
    'Żółć',
    'Łódź',
    'Ö',
    '99 Luftballons',
    'Bez tytułu 2 czyli coś',
    'Rls',
  ])('keeps %p as a real title', (title) => {
    expect(JUNK_TITLE.test(title)).toBe(false);
  });
});

describe('hasRealKey edge cases', () => {
  it.each([
    ['no key', null, 'Am', false],
    ['an empty key', '', 'Am', false],
    ['C with chords', 'C', 'C G', true],
    ['C with no chords', 'C', null, false],
    ['C with blank chords', 'C', '   ', false],
    ['another key with no chords', 'G', null, true],
    ['a lower case c with no chords', 'c', null, true],
  ])('%s', (_name, key, chords, expected) => {
    expect(hasRealKey(song({ key, chords }))).toBe(expected);
  });

  it('accepts C when only the lyrics carry chords', () => {
    expect(hasRealKey(song({ key: 'C', chords: null, lyrics_with_chords: '[C]Hello' }))).toBe(true);
  });
});

describe('chord review edge cases', () => {
  it.each([
    ['agree', true],
    ['check', true],
    ['conflict', true],
    ['no_sheet', false],
    ['no_audio', false],
    ['unreadable_sheet', false],
    [null, false],
    [undefined, false],
  ] as const)('review status %p carries a verdict: %s', (status, expected) => {
    expect(hasChordReview(song({ chord_review_status: status }))).toBe(expected);
  });

  it('fails only a conflict, also for a song with no status', () => {
    expect(chordsMatchRecording(song({ chord_review_status: 'conflict' }))).toBe(false);
    expect(chordsMatchRecording(song({ chord_review_status: 'check' }))).toBe(true);
    expect(chordsMatchRecording(song())).toBe(true);
  });
});

describe('chordsListIsClean edge cases', () => {
  it.each([
    ['null', null, true],
    ['empty', '', true],
    ['exactly 300 characters', 'C'.repeat(300), true],
    ['301 characters', 'C'.repeat(301), false],
    ['a newline', 'Am\nG', false],
    ['a trailing newline', 'Am G\n', false],
    ['a carriage return only', 'Am\rG', true],
    ['a tab line', 'e|---0---|', false],
    ['two dashes', 'e|--0--|', true],
    ['three dashes with no bar', 'Am --- G', true],
    ['a bar followed by three dashes', '|x| ---', false],
    ['three dashes before a bar', '--- |x|', true],
    ['Polish letters', 'Żółć', true],
  ])('%s', (_name, chords, expected) => {
    expect(chordsListIsClean(song({ chords }))).toBe(expected);
  });
});

describe('linksAreValid edge cases', () => {
  it.each([
    ['https://open.spotify.com/track/1', true],
    ['http://spotify.com/x', true],
    ['https://spotify.link/abc', true],
    ['https://OPEN.SPOTIFY.COM/x', true],
    ['https://open.spotify.com:443/x', true],
    ['https://notspotify.com/x', false],
    ['https://spotify.com.evil.example/x', false],
    ['https://evil.example/?u=spotify.com', false],
    ['https://user@evil.example/spotify.com', false],
    ['javascript:alert(1)', false],
    ['ftp://spotify.com/x', false],
    ['data:text/html,spotify.com', false],
    ['open.spotify.com/track/1', false],
    ['not a url', false],
  ])('spotify link %p is valid: %s', (url, expected) => {
    expect(linksAreValid(song({ spotify_link_url: url }))).toBe(expected);
  });

  it.each([
    ['https://www.youtube.com/watch?v=x', true],
    ['https://youtu.be/x', true],
    ['https://music.youtube.com/x', true],
    ['https://evilyoutube.com/x', false],
    ['https://youtube.com.evil.example/x', false],
    ['https://open.spotify.com/x', false],
  ])('youtube link %p is valid: %s', (url, expected) => {
    expect(linksAreValid(song({ youtube_url: url }))).toBe(expected);
  });

  it.each([
    ['https://tabs.ultimate-guitar.com/x', true],
    ['http://wywrota.pl/x', true],
    ['ftp://wywrota.pl/x', false],
    ['javascript:alert(1)', false],
    ['wywrota.pl', false],
  ])('tab link %p is valid: %s', (url, expected) => {
    expect(linksAreValid(song({ ultimate_guitar_link: url }))).toBe(expected);
  });

  it('is valid with no links at all and with empty strings, and fails when any one link is bad', () => {
    expect(linksAreValid(song())).toBe(true);
    expect(linksAreValid(song({ spotify_link_url: '', youtube_url: '' }))).toBe(true);
    expect(
      linksAreValid(
        song({
          spotify_link_url: 'https://open.spotify.com/x',
          youtube_url: 'https://evil.example',
        })
      )
    ).toBe(false);
  });

  it('copes with a 10 000 character URL', () => {
    expect(
      linksAreValid(song({ ultimate_guitar_link: `https://example.com/${'a'.repeat(10_000)}` }))
    ).toBe(true);
  });
});

describe('normaliseSongText edge cases', () => {
  it.each([
    [null, ''],
    ['', ''],
    ['   ', ''],
    ['!!!', ''],
    ['The Beatles', 'beatles'],
    ['THE', 'the'],
    ['Theory of a Deadman', 'theory of a deadman'],
    ['Gęś', 'ges'],
    ['Ścieżka', 'sciezka'],
    ['Song (Live)', 'song'],
    ['Song [Remastered 2009]', 'song'],
    ['Song - 2011 Remaster', 'song'],
    ['Song - Live at Wembley', 'song'],
    ['Song - Part 2', 'song part 2'],
    ['Song (a) (b)', 'song'],
    ['  Many    spaces  ', 'many spaces'],
    ['Rock&Roll', 'rock roll'],
    ['😀 Song', 'song'],
  ])('%p becomes %p', (value, expected) => {
    expect(normaliseSongText(value)).toBe(expected);
  });

  it('is idempotent', () => {
    for (const value of ['The Beatles (Live)', 'Ścieżka - Remastered', 'a  b']) {
      const once = normaliseSongText(value);
      expect(normaliseSongText(once)).toBe(once);
    }
  });

  it('copes with 10 000 characters of brackets without hanging', () => {
    expect(normaliseSongText('('.repeat(10_000))).toBe('');
  });
});

describe('songIdentityOf and isUnique edge cases', () => {
  it('has no identity for a song without a usable title', () => {
    expect(songIdentityOf(song({ title: '' }))).toBeNull();
    expect(songIdentityOf(song({ title: '(Live)' }))).toBeNull();
  });

  it('has an identity with an empty author part when the author is missing', () => {
    expect(songIdentityOf(song({ title: 'Hello', author: null }))).toBe('hello|');
  });

  it('joins the same song in different spellings to one identity', () => {
    expect(songIdentityOf(song({ title: 'Gęś (Live)', author: 'The Band' }))).toBe(
      songIdentityOf(song({ title: 'ges', author: 'band' }))
    );
  });

  it('is unique with a count of 0 or 1 or no entry, and not at 2', () => {
    const s = song({ title: 'Hello', author: 'Adele' });
    expect(isUnique(s, ctx())).toBe(true);
    expect(isUnique(s, ctx([['hello|adele', 0]]))).toBe(true);
    expect(isUnique(s, ctx([['hello|adele', 1]]))).toBe(true);
    expect(isUnique(s, ctx([['hello|adele', 2]]))).toBe(false);
  });

  it('is unique for a song with no identity, whatever the counts', () => {
    expect(isUnique(song({ title: '' }), ctx([['|', 9]]))).toBe(true);
  });
});

describe('draftIsFresh edge cases', () => {
  const created = (ageMs: number) =>
    song({ created_at: new Date(NOW.getTime() - ageMs).toISOString() });

  it.each([
    ['now', 0, true],
    ['one day old', DAY, true],
    ['exactly 30 days old', DRAFT_MAX_AGE_DAYS * DAY, true],
    ['30 days and 1 ms old', DRAFT_MAX_AGE_DAYS * DAY + 1, false],
    ['a year old', 365 * DAY, false],
    ['created in the future', -DAY, true],
  ])('a draft created %s is fresh: %s', (_name, ageMs, expected) => {
    expect(draftIsFresh(created(ageMs), ctx())).toBe(expected);
  });

  it.each(['', 'not a date', '2026-13-45'])(
    'treats an unreadable date %p as stale, not as an error',
    (created_at) => {
      expect(draftIsFresh(song({ created_at }), ctx())).toBe(false);
    }
  );

  it('moves with the clock of the context, not the system clock', () => {
    const s = song({ created_at: '2026-12-01T00:00:00Z' });
    expect(
      draftIsFresh(s, { now: new Date('2026-12-10T00:00:00Z'), identityCounts: new Map() })
    ).toBe(true);
    expect(
      draftIsFresh(s, { now: new Date('2027-03-01T00:00:00Z'), identityCounts: new Map() })
    ).toBe(false);
  });
});

describe('normaliseSongText letters without a decomposition', () => {
  it.each([
    ['Żółć', 'zolc'],
    ['ŁÓDŹ', 'lodz'],
    ['Miłość', 'milosc'],
    ['Ørjan Đorđe', 'orjan dorde'],
    ['Straße, Æther, Œuvre', 'strasse aether oeuvre'],
  ])('reads %s as %s', (value, expected) => {
    expect(normaliseSongText(value)).toBe(expected);
  });

  it('keeps Łzy apart from Zy', () => {
    expect(normaliseSongText('Łzy')).not.toBe(normaliseSongText('Zy'));
  });
});
