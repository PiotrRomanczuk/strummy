/**
 * What a confident Spotify match may write into a song: only the fields the
 * song does not have yet. A sync must never replace data a teacher entered
 * (owner decision 2026-12-23) — it used to overwrite the author, cover and
 * length on every run and set the release year to null when Spotify had none.
 */
export type SongSpotifyFields = {
  author?: string | null;
  cover_image_url?: string | null;
  duration_ms?: number | null;
  release_year?: number | null;
  spotify_link_url?: string | null;
};

export type SpotifyTrackFields = {
  external_urls: { spotify: string };
  duration_ms?: number | null;
  artists?: { name: string }[];
  album: { release_date?: string | null; images: { url: string }[] };
};

export type SongSpotifyFill = {
  author?: string;
  cover_image_url?: string;
  duration_ms?: number;
  release_year?: number;
  spotify_link_url?: string;
};

/** "Unknown" is the placeholder the song import writes for a missing author. */
const isBlank = (value: string | null | undefined): boolean =>
  !value || value.trim() === '' || value.trim().toLowerCase() === 'unknown';

function releaseYear(date: string | null | undefined): number | undefined {
  const year = date ? Number.parseInt(date.split('-')[0], 10) : Number.NaN;
  // The range songs_release_year_check accepts: a year outside it would fail the whole update.
  return Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : undefined;
}

export function spotifyFillFor(
  song: SongSpotifyFields,
  track: SpotifyTrackFields
): SongSpotifyFill {
  const fill: SongSpotifyFill = {};
  const artist = track.artists?.[0]?.name;
  const cover = track.album.images[0]?.url;
  const year = releaseYear(track.album.release_date);

  if (isBlank(song.spotify_link_url)) fill.spotify_link_url = track.external_urls.spotify;
  if (isBlank(song.author) && artist) fill.author = artist;
  if (isBlank(song.cover_image_url) && cover) fill.cover_image_url = cover;
  if (song.duration_ms == null && track.duration_ms) fill.duration_ms = track.duration_ms;
  if (song.release_year == null && year) fill.release_year = year;
  return fill;
}
