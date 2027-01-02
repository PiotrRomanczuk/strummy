import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SongUpdateSchema } from '@/schemas/SongSchema';
import { TEST_ACCOUNT_MUTATION_ERROR, isDemoMutationBlocked } from '@/lib/auth/test-account-guard';
import { songChangeRefusal } from '@/lib/access/song-author';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

export async function PUT(request: NextRequest) {
  return withApiAuth(request, { allowApiKey: true }, async ({ roles, flags, profileId }) => {
    try {
      const supabase = await createClient();

      if (isDemoMutationBlocked(flags.isDevelopment)) {
        return NextResponse.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
      }

      if (!roles.isAdmin && !roles.isTeacher) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
      }

      const parsed = SongUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
          { status: 400 }
        );
      }

      const { id, ...updateFields } = parsed.data;

      const refusal = await songChangeRefusal(supabase, id, { profileId, isAdmin: roles.isAdmin });
      if (refusal) return NextResponse.json({ error: refusal.error }, { status: refusal.status });

      const { data: updatedSong, error } = await supabase
        .from('songs')
        .update({ ...updateFields, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .maybeSingle();

      if (error) {
        logger.error('Error updating song', error);
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      if (!updatedSong) {
        return NextResponse.json({ error: 'No song found with the specified ID' }, { status: 404 });
      }

      return NextResponse.json({ song: updatedSong }, { status: 200 });
    } catch (error) {
      logger.error('Unexpected error in song update API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
