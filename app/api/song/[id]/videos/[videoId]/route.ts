import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { UpdateSongVideoInputSchema } from '@/schemas/SongVideoSchema';
import { deleteVideoFromDrive } from '@/lib/services/google-drive';
import { withApiAuth, type WithApiAuthOptions } from '@/lib/auth/withApiAuth';
import { mayChangeAuthored } from '@/lib/access/song-content-author';
import { createLogger } from '@/lib/logger';
import { databaseError, productionErrorResponse } from '@/lib/api/production-error-response';

const log = createLogger('SongVideoAPI');

type RouteParams = { params: Promise<{ id: string; videoId: string }> };

/** Staff only (the gate also refuses a demo account); API keys stay accepted. */
const STAFF_WITH_KEY: WithApiAuthOptions = {
  allowApiKey: true,
  requiredRole: ['admin', 'teacher'],
};

/**
 * The video's Drive file and author, read BEFORE anything is changed: RLS
 * refusing an update or a delete changes 0 rows without an error, and Drive
 * would already be gone. Null = no such video (or not visible).
 */
async function loadVideo(songId: string, videoId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('song_videos')
    .select('google_drive_file_id, uploaded_by')
    .eq('id', videoId)
    .eq('song_id', songId)
    .maybeSingle();
  return data;
}

/**
 * PATCH /api/song/[id]/videos/[videoId]
 * Update video title, order, etc. Its uploader or an admin.
 */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  return withApiAuth(request, STAFF_WITH_KEY, async ({ user, roles }) => {
    try {
      const { id: songId, videoId } = await params;

      const existing = await loadVideo(songId, videoId);
      if (!existing) return productionErrorResponse('notFound');
      if (!mayChangeAuthored(existing.uploaded_by, user.id, roles.isAdmin)) {
        return productionErrorResponse('forbidden');
      }

      const body = await request.json();
      const updates = UpdateSongVideoInputSchema.parse(body);

      const supabase = await createClient();
      const { data: video, error } = await supabase
        .from('song_videos')
        .update(updates)
        .eq('id', videoId)
        .eq('song_id', songId)
        .select()
        .single();

      if (error) {
        log.error('Error updating video', { error, videoId });
        return productionErrorResponse(databaseError(error));
      }

      if (!video) {
        return productionErrorResponse('notFound');
      }

      return NextResponse.json({ video });
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') {
        return productionErrorResponse('invalidInput');
      }
      log.error('Unexpected error updating video', { error });
      return productionErrorResponse('serverError');
    }
  });
}

/**
 * DELETE /api/song/[id]/videos/[videoId]
 * Delete video from DB and Google Drive. Its uploader or an admin.
 */
export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  return withApiAuth(_request, STAFF_WITH_KEY, async ({ user, roles }) => {
    try {
      const { id: songId, videoId } = await params;

      const video = await loadVideo(songId, videoId);
      if (!video) {
        return productionErrorResponse('notFound');
      }
      if (!mayChangeAuthored(video.uploaded_by, user.id, roles.isAdmin)) {
        return productionErrorResponse('forbidden');
      }

      // Delete from Google Drive (best-effort)
      try {
        await deleteVideoFromDrive(user.id, video.google_drive_file_id);
      } catch (err) {
        log.warn('Failed to delete from Drive, continuing DB delete', { err, videoId });
      }

      // Delete from database
      const supabase = await createClient();
      const { error } = await supabase
        .from('song_videos')
        .delete()
        .eq('id', videoId)
        .eq('song_id', songId);

      if (error) {
        log.error('Error deleting video from DB', { error, videoId });
        return productionErrorResponse('serverError');
      }

      return NextResponse.json({ success: true });
    } catch (error) {
      log.error('Unexpected error deleting video', { error });
      return productionErrorResponse('serverError');
    }
  });
}
