import { NextResponse } from 'next/server';
import { searchTracks, searchArtists } from '@/lib/spotify';
import { SpotifyApiTrack, SpotifyApiArtist } from '@/types/spotify';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

type SpotifyError = { message: string; status: number };

/** Spotify's own error, logged; the caller gets fixed text and Spotify's status. */
function spotifyFailure(error: SpotifyError) {
  logger.error('Spotify Search API error:', error);
  return NextResponse.json({ error: 'Spotify search failed' }, { status: error.status });
}

/** Search Spotify tracks or artists. Admin and teacher. */
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: ['admin', 'teacher'] }, async () => {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');

    const type = searchParams.get('type') || 'track';

    if (!query) {
      return NextResponse.json({ error: 'Query parameter "q" is required' }, { status: 400 });
    }

    try {
      if (type === 'artist') {
        const data = (await searchArtists(query)) as {
          error?: SpotifyError;
          artists: { items: SpotifyApiArtist[] };
        };

        if (data.error) return spotifyFailure(data.error);

        const results = data.artists.items.map((artist: SpotifyApiArtist) => ({
          id: artist.id,
          name: artist.name,
          image: artist.images[0]?.url,
          popularity: artist.popularity,
          genres: artist.genres,
          url: artist.external_urls.spotify,
        }));

        return NextResponse.json({ results });
      } else {
        const data = (await searchTracks(query)) as {
          error?: SpotifyError;
          tracks: { items: SpotifyApiTrack[] };
        };

        if (data.error) return spotifyFailure(data.error);

        const results = data.tracks.items.map((track: SpotifyApiTrack) => ({
          id: track.id,
          name: track.name,
          artist: track.artists[0].name,
          album: track.album.name,
          url: track.external_urls.spotify,
          coverUrl: track.album.images[0]?.url,
          duration_ms: track.duration_ms,
          release_date: track.album.release_date,
        }));

        return NextResponse.json({ results });
      }
    } catch (error) {
      logger.error('Spotify Search Error:', error);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
  });
}
