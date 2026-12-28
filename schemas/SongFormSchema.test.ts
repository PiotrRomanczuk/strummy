/**
 * What the song form accepts, field by field, at the edges. The same numbers are checked against the database in
 * lib/testing/rls/song-form-limits.rls.test.ts: a value the form lets through must also save.
 */

import { LYRICS_MAX_LENGTH, MusicKeyEnum } from './CommonSchema';
import { SongCreateSchema, SongEditSchema, songIssuesToErrors } from './SongFormSchema';

const SONG = {
  title: 'Wonderwall',
  author: 'Oasis',
  level: 'beginner',
  key: null,
  capo_fret: null,
  tempo: null,
  time_signature: null,
  release_year: null,
  chords: null,
  strumming_pattern: null,
  notes: null,
  lyrics_with_chords: null,
  tab_notation: null,
  category: null,
  youtube_url: null,
  spotify_link_url: null,
  ultimate_guitar_link: null,
  tiktok_short_url: null,
  cover_image_url: null,
  is_draft: false,
};
const errorsOf = (change: Record<string, unknown>) => {
  const parsed = SongCreateSchema.safeParse({ ...SONG, ...change });
  return parsed.success ? {} : songIssuesToErrors(parsed.error.issues);
};
const text = (length: number) => 'ż'.repeat(length);

describe('the song form', () => {
  it('needs a title, an artist and a level, and nothing else', () => {
    expect(errorsOf({})).toEqual({});
    expect(errorsOf({ title: '', author: '', level: '' })).toEqual({
      title: 'title_required',
      author: 'author_required',
      level: 'level_required',
    });
  });

  it.each([
    ['title', 200],
    ['author', 100],
    ['category', 50],
    ['chords', 500],
    ['strumming_pattern', 100],
    ['notes', 4000],
    ['lyrics_with_chords', LYRICS_MAX_LENGTH],
    ['tab_notation', LYRICS_MAX_LENGTH],
  ])('takes a %s of %i characters and no more', (field, max) => {
    expect(errorsOf({ [field]: text(max) })).toEqual({});
    expect(errorsOf({ [field]: text(max + 1) })).toEqual({ [field]: 'invalid' });
  });

  it.each([
    ['capo_fret', 0, 20],
    ['tempo', 20, 300],
    ['time_signature', 1, 16],
    ['release_year', 1500, 2100],
  ])('takes a whole %s from %i to %i', (field, min, max) => {
    for (const value of [min, max]) expect(errorsOf({ [field]: value })).toEqual({});
    for (const value of [min - 1, max + 1, min + 0.5]) {
      expect([value, errorsOf({ [field]: value })]).toEqual([value, { [field]: 'invalid' }]);
    }
  });

  it.each([
    'youtube_url',
    'spotify_link_url',
    'ultimate_guitar_link',
    'tiktok_short_url',
    'cover_image_url',
  ])('says that a %s is not a link', (field) => {
    expect(errorsOf({ [field]: 'https://youtu.be/abc?t=1' })).toEqual({});
    expect(errorsOf({ [field]: 'youtube' })).toEqual({ [field]: 'url_invalid' });
  });

  it('takes keys with flats, and no key it does not know', () => {
    for (const key of [...MusicKeyEnum.options, null]) expect(errorsOf({ key })).toEqual({});
    expect(MusicKeyEnum.options).toEqual(expect.arrayContaining(['Bb', 'Eb', 'Ebm', 'F#m']));
    for (const key of ['H', 'am', '']) expect(errorsOf({ key })).toEqual({ key: 'invalid' });
  });

  it('gives each field one reason, the first', () => {
    const issues = [
      { path: ['title'], message: 'title_required' },
      { path: ['title'], message: 'Too short' },
      { path: [], message: 'whole form' },
    ];
    expect(songIssuesToErrors(issues as never)).toEqual({ title: 'title_required' });
  });

  it('an edit names the song it changes', () => {
    const id = '3f8b8f0e-5b43-4b8e-9d0a-1f2e3d4c5b6a';
    expect(SongEditSchema.safeParse({ ...SONG, id }).success).toBe(true);
    expect(SongEditSchema.safeParse({ ...SONG, id: 'nope' }).success).toBe(false);
  });
});
