import { NextResponse } from 'next/server';
import { withApiAuth, type ApiAuthed } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { logShortcutImport } from '@/lib/services/shortcut-import-log';
import { importNowPlaying, type ImportOutcome } from './import-now-playing';

function importStatus(status: number): 'success' | 'duplicate' | 'error' {
  if (status === 201) return 'success';
  return status === 409 ? 'duplicate' : 'error';
}

/** The attempt as a row of the import log. */
function recordImport({ user, via }: ApiAuthed, outcome: ImportOutcome) {
  const { status, body, track, songId } = outcome;
  return logShortcutImport({
    user_id: user.id,
    source: via === 'api-key' ? 'shortcut' : 'api',
    status: importStatus(status),
    http_status: status,
    error_message: body.error ?? null,
    spotify_track_id: track?.id ?? null,
    song_title: track?.title ?? null,
    song_artist: track?.artist ?? null,
    song_id: songId ?? null,
  });
}

/**
 * POST /api/spotify/send-to-strummy
 * One-tap: gets currently playing track from Spotify → creates draft song.
 * This is the single endpoint the Apple Shortcut calls.
 * Admin only (session or API key): it reads what plays on the owner's Spotify account.
 * Every attempt is written to the import log.
 */
export async function POST(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin', allowApiKey: true }, async (authed) => {
    let outcome: ImportOutcome;
    try {
      outcome = await importNowPlaying(authed.profileId);
    } catch (error) {
      logger.error('[send-to-strummy] Unexpected error', { error: String(error) });
      outcome = { status: 500, body: { error: 'Internal server error' } };
    }
    await recordImport(authed, outcome);
    return NextResponse.json(outcome.body, { status: outcome.status });
  });
}
