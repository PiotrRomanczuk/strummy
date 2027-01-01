import { spotifyFillFor, type SpotifyTrackFields } from './song-spotify-fill';

const track: SpotifyTrackFields = {
  external_urls: { spotify: 'https://open.spotify.com/track/abc' },
  duration_ms: 258000,
  artists: [{ name: 'Oasis' }, { name: 'Someone Else' }],
  album: { release_date: '1995-10-02', images: [{ url: 'https://img/cover.jpg' }] },
};

describe('spotifyFillFor', () => {
  it('fills every field of a song that has none', () => {
    expect(spotifyFillFor({}, track)).toEqual({
      spotify_link_url: 'https://open.spotify.com/track/abc',
      author: 'Oasis',
      cover_image_url: 'https://img/cover.jpg',
      duration_ms: 258000,
      release_year: 1995,
    });
  });

  it('writes nothing over data the song already has', () => {
    const song = {
      author: 'Oasis (live)',
      cover_image_url: 'https://own/cover.png',
      duration_ms: 1,
      release_year: 1996,
      spotify_link_url: 'https://open.spotify.com/track/own',
    };

    expect(spotifyFillFor(song, track)).toEqual({});
  });

  it.each(['', '   ', 'Unknown', 'unknown', null, undefined])(
    'treats the author %p as missing',
    (author) => {
      expect(spotifyFillFor({ author }, track).author).toBe('Oasis');
    }
  );

  it('keeps a release year and length of 0 apart from "missing"', () => {
    const fill = spotifyFillFor({ duration_ms: 0, release_year: 0 }, track);

    expect(fill.duration_ms).toBeUndefined();
    expect(fill.release_year).toBeUndefined();
  });

  it.each([null, undefined, '', 'soon', '0000', '1899', '2101-01-01'])(
    'never writes a release year Spotify does not have (%p)',
    (release_date) => {
      const fill = spotifyFillFor({}, { ...track, album: { ...track.album, release_date } });

      expect('release_year' in fill).toBe(false);
    }
  );

  it.each([
    ['1900', 1900],
    ['2100-12-31', 2100],
  ])('accepts the edge year %s', (release_date, year) => {
    const fill = spotifyFillFor({}, { ...track, album: { ...track.album, release_date } });

    expect(fill.release_year).toBe(year);
  });

  it('leaves out what the track lacks: artist, cover, length', () => {
    const bare: SpotifyTrackFields = {
      external_urls: { spotify: 'https://open.spotify.com/track/abc' },
      duration_ms: null,
      album: { images: [] },
    };

    expect(spotifyFillFor({}, bare)).toEqual({
      spotify_link_url: 'https://open.spotify.com/track/abc',
    });
  });
});
