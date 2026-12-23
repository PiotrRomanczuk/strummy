import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

const StatusSchema = z.enum(['pending', 'approved', 'rejected', 'auto_applied']).catch('pending');
const PageSchema = z.coerce.number().int().min(1).catch(1);
const LimitSchema = z.coerce.number().int().min(1).catch(20);
const MAX_LIMIT = 100;

/** Pending (or other status) Spotify matches for review. Admin only. */
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async () => {
    const supabase = await createClient();

    try {
      // Parse query parameters
      const url = new URL(request.url);
      const status = StatusSchema.parse(url.searchParams.get('status') ?? undefined);
      const page = PageSchema.parse(url.searchParams.get('page') ?? undefined);
      const limit = Math.min(
        LimitSchema.parse(url.searchParams.get('limit') ?? undefined),
        MAX_LIMIT
      );
      const offset = (page - 1) * limit;

      // Get total count
      const { count } = await supabase
        .from('spotify_matches')
        .select('*', { count: 'exact', head: true })
        .eq('status', status);

      // Get matches with song details
      const { data: matches, error } = await supabase
        .from('spotify_matches')
        .select(
          `
        *,
        songs!inner(
          id,
          title,
          author,
          spotify_link_url,
          cover_image_url
        )
      `
        )
        .eq('status', status)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        logger.error('Error listing Spotify matches:', error);
        return NextResponse.json({ error: 'Failed to fetch pending matches' }, { status: 500 });
      }

      return NextResponse.json({
        matches: matches || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          hasNext: offset + limit < (count || 0),
          hasPrev: page > 1,
        },
      });
    } catch (error) {
      logger.error('Error fetching pending matches:', error);
      return NextResponse.json({ error: 'Failed to fetch pending matches' }, { status: 500 });
    }
  });
}
