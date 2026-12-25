import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { UpdateSongVideoInputSchema } from '@/schemas/SongVideoSchema';
import { withApiAuth, type WithApiAuthOptions } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';

const log = createLogger('DriveVideosAPI');

/** Admin or teacher; the gate refuses a demo account on PATCH and DELETE. */
const STAFF: WithApiAuthOptions = { requiredRole: ['admin', 'teacher'] };

/**
 * GET /api/admin/drive-videos
 * All song_videos joined with song title/author, ordered by song title.
 */
export async function GET(request: NextRequest) {
  return withApiAuth(request, STAFF, async () => {
    try {
      const supabase = await createClient();
      const { data: videos, error } = await supabase
        .from('song_videos')
        .select('*, songs(id, title, author)')
        .order('created_at', { ascending: false });

      if (error) {
        log.error('Error fetching videos', { error });
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
      }

      return NextResponse.json({ videos: videos ?? [] });
    } catch (error) {
      log.error('Unexpected error fetching videos', { error });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

/**
 * PATCH /api/admin/drive-videos
 * Update video title/display_order. Body: { videoId, songId, updates }
 */
export async function PATCH(request: NextRequest) {
  return withApiAuth(request, STAFF, async () => {
    try {
      const body = await request.json();
      const { videoId, songId, updates: rawUpdates } = body;

      if (!videoId || !songId) {
        return NextResponse.json({ error: 'videoId and songId are required' }, { status: 400 });
      }

      const updates = UpdateSongVideoInputSchema.parse(rawUpdates);

      const supabase = await createClient();
      const { data: video, error } = await supabase
        .from('song_videos')
        .update(updates)
        .eq('id', videoId)
        .eq('song_id', songId)
        .select()
        .maybeSingle();

      if (error) {
        log.error('Error updating video', { error, videoId });
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
      }
      // No row: the video does not exist, or it is another teacher's (RLS changes nothing).
      if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 });

      return NextResponse.json({ video });
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') {
        return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
      }
      log.error('Unexpected error updating video', { error });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

/**
 * DELETE /api/admin/drive-videos
 * Delete video from DB. Body: { videoId, songId }
 */
export async function DELETE(request: NextRequest) {
  return withApiAuth(request, STAFF, async () => {
    try {
      const body = await request.json();
      const { videoId, songId } = body;

      if (!videoId || !songId) {
        return NextResponse.json({ error: 'videoId and songId are required' }, { status: 400 });
      }

      const supabase = await createClient();
      const { data: removed, error } = await supabase
        .from('song_videos')
        .delete()
        .eq('id', videoId)
        .eq('song_id', songId)
        .select('id');

      if (error) {
        log.error('Error deleting video', { error, videoId });
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
      }
      // Nothing removed: the video does not exist, or it is another teacher's.
      if (!removed || removed.length === 0) {
        return NextResponse.json({ error: 'Video not found' }, { status: 404 });
      }

      return NextResponse.json({ success: true });
    } catch (error) {
      log.error('Unexpected error deleting video', { error });
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
