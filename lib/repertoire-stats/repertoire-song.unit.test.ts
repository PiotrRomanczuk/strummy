/**
 * toRepertoireSong (SNG-13): the join of a song, its analysis and its transcription. Rows come from jsonb and
 * numeric columns, so numbers arrive as strings and stats can be garbage; the statistics must read them or say
 * "nothing", never throw or invent numbers.
 */

import { analysisRow, makeSong, songRow, TRACK_STATS } from './repertoire-song.fixture';
import { toRepertoireSong } from './repertoire-song';

describe('toRepertoireSong', () => {
  it('maps the entered values and defaults a missing capo to 0', () => {
    const song = toRepertoireSong(songRow({ capo_fret: null }), undefined, undefined);
    expect(song.entered).toEqual({
      tempo: 87,
      key: 'F#m',
      capo: 0,
      durationMs: 258_000,
      chords: 'F#m, A, E, B',
    });
    expect(song.measured).toBeNull();
    expect(song.transcription).toBeNull();
    expect(song.students).toBe(0);
  });

  it.each([
    ['https://youtu.be/x', true],
    ['  ', false],
    ['', false],
    [null, false],
  ])('hasLink for youtube_url %j is %s', (url, expected) => {
    expect(toRepertoireSong(songRow({ youtube_url: url }), undefined, undefined).hasLink).toBe(
      expected
    );
  });

  it('reads numeric columns that arrive as strings', () => {
    const song = toRepertoireSong(
      songRow(),
      analysisRow({
        bpm: '87.5' as unknown as number,
        key_strength: '0.75',
        capo_fret: '3',
      }),
      undefined
    );
    expect(song.measured?.bpm).toBe(87.5);
    expect(song.measured?.keyStrength).toBe(0.75);
    expect(song.measured?.suggestedCapo).toBe(3);
  });

  it.each([null, undefined, 'abc', Number.NaN, Infinity, {}])(
    'treats key_strength / capo %j as unknown, not 0',
    (value) => {
      const song = toRepertoireSong(
        songRow(),
        analysisRow({ key_strength: value, capo_fret: value }),
        undefined
      );
      expect(song.measured?.keyStrength).toBeNull();
      expect(song.measured?.suggestedCapo).toBeNull();
    }
  );

  it('keeps a null bpm null, and a missing chord list empty', () => {
    const song = toRepertoireSong(songRow(), analysisRow({ bpm: null, chords: null }), undefined);
    expect(song.measured?.bpm).toBeNull();
    expect(song.measured?.chords).toEqual([]);
  });

  it('passes the duration verdict through, including "does not match"', () => {
    const song = toRepertoireSong(songRow(), analysisRow({ duration_matches: false }), undefined);
    expect(song.measured?.durationMatches).toBe(false);
  });

  it('reads progressions and writes minor-key numerals against the minor tonic', () => {
    // song2logic writes against the parallel major ("i bIII bVII IV" for a minor song); the app shows i III VII IV.
    const song = makeSong('p');
    expect(song.measured?.progressions).toHaveLength(1);
    expect(song.measured?.progressions[0].chords).toEqual(['F#m', 'A', 'E', 'B']);
    expect(song.measured?.progressions[0].roman).toEqual(['i', 'III', 'VII', 'IV']);
  });

  it('keeps numerals of a major key as written', () => {
    const song = makeSong('p', {
      song: { key: 'G' },
      analysis: {
        key: 'G',
        progressions: [{ roman: ['I', 'V', 'vi', 'IV'], chords: ['G', 'D', 'Em', 'C'], bars: 8 }],
      },
    });
    expect(song.measured?.progressions[0].roman).toEqual(['I', 'V', 'vi', 'IV']);
  });

  it.each([null, 'x', [{ roman: 'I' }], [{ roman: ['I'], chords: ['G'] }], {}])(
    'reads malformed progressions %j as none',
    (progressions) => {
      const song = toRepertoireSong(songRow(), analysisRow({ progressions }), undefined);
      expect(song.measured?.progressions).toEqual([]);
    }
  );

  it('summarises the transcription per track with the note count', () => {
    const song = makeSong('t', { stats: TRACK_STATS });
    expect(song.transcription?.notes).toBe(700);
    expect(song.transcription?.tracks.Bas).toEqual({
      notes: 400,
      low: 30,
      high: 52,
      perBar: 3.1,
      activeShare: 0.9,
    });
    expect(Object.keys(song.transcription?.tracks ?? {}).sort()).toEqual(['Bas', 'Wokal']);
  });

  it.each([null, 'broken', 42, { Bas: { notes: 'many' } }])(
    'reads unparsable transcription stats %j as no tracks, keeping the note count',
    (stats) => {
      const song = makeSong('t', { stats });
      expect(song.transcription).toEqual({ notes: 700, tracks: {} });
    }
  );

  it('carries the student count', () => {
    expect(makeSong('s', { students: 7 }).students).toBe(7);
  });
});
