import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import { getTrack, getAudioFeatures } from '@/lib/spotify';
import { SongDraftSchema } from '@/schemas/SongSchema';
import {
  mapSpotifyToSongDraft,
  type SpotifyAudioFeatures,
} from '@/app/api/song/from-spotify/spotify-mapper';
import { logger } from '@/lib/logger';
import type { SpotifyApiTrack } from '@/types/spotify';

type NowPlaying = NonNullable<Awaited<ReturnType<typeof getCurrentlyPlaying>>>;

/** What one attempt answers, and which track and song it was about. */
export type ImportOutcome = {
  status: number;
  body: Record<string, unknown> & { error?: string };
  track?: NowPlaying;
  songId?: string;
};

const failed = (status: number, error: string, track?: NowPlaying): ImportOutcome => ({
  status,
  body: { error },
  track,
});

async function readNowPlaying(): Promise<NowPlaying | ImportOutcome> {
  try {
    const playing = await getCurrentlyPlaying();
    return playing ?? failed(404, 'Nothing is playing on Spotify right now');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('SPOTIFY_USER_REFRESH_TOKEN')) {
      return failed(503, 'Spotify not connected. Visit /dashboard/admin/spotify-connect');
    }
    logger.error('[send-to-strummy] Now-playing fetch failed', { error: message });
    return failed(502, 'Spotify request failed');
  }
}

/** The track's full metadata mapped to a song; audio features are optional. */
async function draftFor(nowPlaying: NowPlaying) {
  const track = (await getTrack(nowPlaying.id)) as SpotifyApiTrack;
  let features: SpotifyAudioFeatures | null = null;
  try {
    features = (await getAudioFeatures(nowPlaying.id)) as SpotifyAudioFeatures;
  } catch {
    // Non-critical
  }
  return SongDraftSchema.safeParse(mapSpotifyToSongDraft(track, features));
}

async function saveSong(
  draft: Record<string, unknown>,
  profileId: string,
  track: NowPlaying
): Promise<ImportOutcome> {
  const { title, artist } = track;
  const { data: song, error } = await createAdminClient()
    .from('songs')
    .insert({ ...(draft as { title: string }), created_by: profileId })
    .select()
    .single();

  if (error?.code === '23505') {
    const body = {
      error: `${title} by ${artist} already exists in Strummy`,
      existing: true,
      track: { title, artist },
    };
    return { status: 409, body, track };
  }
  if (error) {
    logger.error('[send-to-strummy] DB error', { code: error.code });
    return failed(500, 'Failed to save the song', track);
  }
  const message = `Added ${title} by ${artist} to Strummy`;
  return { status: 201, body: { song, source: 'now-playing', message }, track, songId: song.id };
}

/** The currently playing track saved as a draft song of `profileId`. */
export async function importNowPlaying(profileId: string): Promise<ImportOutcome> {
  const playing = await readNowPlaying();
  if ('status' in playing) return playing;

  let draft: Awaited<ReturnType<typeof draftFor>>;
  try {
    draft = await draftFor(playing);
  } catch (error) {
    logger.error('[send-to-strummy] Track fetch failed', { error: String(error) });
    return failed(502, 'Failed to fetch track from Spotify', playing);
  }
  if (!draft.success) {
    const details = draft.error.flatten().fieldErrors;
    const body = { error: 'Song data validation failed', details };
    return { status: 422, body, track: playing };
  }
  return saveSong(draft.data, profileId, playing);
}
