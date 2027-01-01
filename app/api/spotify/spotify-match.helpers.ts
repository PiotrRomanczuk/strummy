/**
 * Spotify matches (`spotify_matches`) and songs: which match columns a Spotify
 * track fills, and which song fields approving a match sets.
 *
 * Typed against `database.types.ts`: a column name the table does not have
 * fails `npm run typecheck` instead of being dropped or rejected at runtime.
 */
import type { SpotifyTrack } from '@/lib/services/ai-song-matching';
import type { Database } from '@/types/database.types';
import type { SpotifyApiTrack } from '@/types/spotify';

type Tables = Database['public']['Tables'];
type MatchRow = Tables['spotify_matches']['Row'];
type MatchInsert = Tables['spotify_matches']['Insert'];
type SongUpdate = Tables['songs']['Update'];

/** The columns of a match that approving it copies onto the song. */
export type MatchSongSource = Pick<
  MatchRow,
  'url' | 'duration_ms' | 'release_date' | 'artist_name' | 'cover_image_url'
>;

/** The track columns of a match row: everything but the song, the score and the review. */
export type MatchTrackColumns = MatchSongSource &
  Pick<MatchInsert, 'track_id' | 'track_name' | 'album_name' | 'preview_url' | 'popularity'>;

/** `artist_name` is NOT NULL: a track without an artist is stored with this placeholder. */
export const UNKNOWN_ARTIST = 'Unknown';

/**
 * Year of a Spotify release date ("YYYY", "YYYY-MM" or "YYYY-MM-DD"), within
 * the range `songs.release_year` accepts (`songs_release_year_check`).
 */
function releaseYearOf(releaseDate: string | null): number | undefined {
  if (!releaseDate) return undefined;
  const year = Number.parseInt(releaseDate, 10);
  return year >= 1900 && year <= 2100 ? year : undefined;
}

/** The song-facing columns of a Spotify track, as a match row stores them. */
export function songSourceFromTrack(track: SpotifyApiTrack): MatchSongSource {
  return {
    url: track.external_urls.spotify,
    duration_ms: track.duration_ms || null,
    release_date: track.album.release_date || null,
    artist_name: track.artists[0]?.name || UNKNOWN_ARTIST,
    cover_image_url: track.album.images?.[0]?.url || null,
  };
}

/** Every track column of a match row, from a Spotify search result. */
export function matchColumnsFromTrack(track: SpotifyTrack): MatchTrackColumns {
  return {
    ...songSourceFromTrack(track),
    track_id: track.id,
    track_name: track.name,
    album_name: track.album.name,
    preview_url: track.preview_url || null,
    popularity: track.popularity,
  };
}

/**
 * The song fields approving a match sets. A field the match does not have is
 * left out, so the song keeps its current value instead of losing it to null.
 */
export function songFieldsFromMatch(match: MatchSongSource): SongUpdate {
  const fields: SongUpdate = { spotify_link_url: match.url };
  if (match.duration_ms) fields.duration_ms = match.duration_ms;
  const year = releaseYearOf(match.release_date);
  if (year !== undefined) fields.release_year = year;
  if (match.artist_name && match.artist_name !== UNKNOWN_ARTIST) fields.author = match.artist_name;
  if (match.cover_image_url) fields.cover_image_url = match.cover_image_url;
  return fields;
}
