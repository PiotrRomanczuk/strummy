import { NextRequest, NextResponse } from 'next/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { apiErrorResponse, dbErrorResponse } from '@/lib/api/error-response';
import { songChangeRefusal } from '@/lib/access/song-author';
import { parseId } from '@/lib/api/validate-id';
import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';
import { ExternalSongUpdateSchema } from '@/schemas/ExternalSongSchema';
import { EXTERNAL_SONG_READ, EXTERNAL_SONG_WRITE } from '../external-songs.constants';

/**
 * External Song by ID API Handler — API key or cookie session.
 *
 * Songs are one shared library: every role reads live songs, a teacher changes
 * the ones they added, an admin all (songs_select_active / songs_*_staff). The gate checks the
 * role; the queries below go through the admin client because an API-key
 * caller has no Supabase session — a user client would run as anon and RLS
 * would return nothing. So the library's scope is repeated by hand: only an
 * admin reaches a soft-deleted song, and nobody writes one.
 */

const log = createLogger('ExternalSongsAPI');

type RouteContext = { params: Promise<{ id: string }> };

async function handled(label: string, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    log.error(`Song ${label} failed`, error);
    return apiErrorResponse('Internal server error', 500);
  }
}

async function findSong(id: string, includeDeleted: boolean, includeDrafts = true) {
  let query = createAdminClient().from('songs').select('*').eq('id', id);
  if (!includeDeleted) query = query.is('deleted_at', null);
  // Drafts are for staff (songs_select_active); the service role does not apply that policy.
  if (!includeDrafts) query = query.eq('is_draft', false);
  return query.maybeSingle();
}

async function readSong({ roles }: AuthedProfile, rawId: string): Promise<Response> {
  const parsed = parseId(rawId, 'Song');
  if (!parsed.ok) return parsed.response;

  const { data: song, error } = await findSong(
    parsed.id,
    roles.isAdmin,
    roles.isAdmin || roles.isTeacher
  );
  if (error) return dbErrorResponse(error, '[External API] Song GET');
  if (!song) return apiErrorResponse('Song not found', 404);

  return NextResponse.json({ song });
}

async function updateSong(
  { profileId, roles }: AuthedProfile,
  request: Request,
  rawId: string
): Promise<Response> {
  const parsed = parseId(rawId, 'Song');
  if (!parsed.ok) return parsed.response;

  const body = ExternalSongUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: 'Invalid song', issues: body.error.issues }, { status: 400 });
  }
  if (Object.keys(body.data).length === 0) return apiErrorResponse('No fields to update', 400);

  const refusal = await songChangeRefusal(createAdminClient(), parsed.id, {
    profileId,
    isAdmin: roles.isAdmin,
  });
  if (refusal) return apiErrorResponse(refusal.error, refusal.status);

  const { data: song, error } = await createAdminClient()
    .from('songs')
    .update(body.data)
    .eq('id', parsed.id)
    .is('deleted_at', null)
    .select()
    .maybeSingle();
  if (error) return dbErrorResponse(error, '[External API] Song PUT');
  if (!song) return apiErrorResponse('Song not found', 404);

  return NextResponse.json({ song, meta: { updated: true } });
}

async function deleteSong({ user }: AuthedProfile, rawId: string): Promise<Response> {
  const parsed = parseId(rawId, 'Song');
  if (!parsed.ok) return parsed.response;

  const found = await findSong(parsed.id, false);
  if (found.error) return dbErrorResponse(found.error, '[External API] Song DELETE');
  if (!found.data) return apiErrorResponse('Song not found', 404);

  const { data, error } = await createAdminClient().rpc('soft_delete_song_with_cascade', {
    song_uuid: parsed.id,
    user_uuid: user.id,
  });
  if (error) return dbErrorResponse(error, '[External API] Song DELETE');

  // The function's own refusals (e.g. the song is on an upcoming lesson) are
  // fixed sentences written for the caller, not driver messages.
  const result = data as { success: boolean; error?: string } | null;
  if (!result?.success) {
    return apiErrorResponse(result?.error ?? 'Song could not be deleted', 409);
  }

  return NextResponse.json({ message: 'Song deleted successfully', meta: { deleted: true } });
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  return withApiAuth(request, EXTERNAL_SONG_READ, async (authed) =>
    handled('GET', async () => readSong(authed, (await params).id))
  );
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  return withApiAuth(request, EXTERNAL_SONG_WRITE, async (authed) =>
    handled('PUT', async () => updateSong(authed, request, (await params).id))
  );
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  return withApiAuth(request, EXTERNAL_SONG_WRITE, async (authed) =>
    handled('DELETE', async () => deleteSong(authed, (await params).id))
  );
}
