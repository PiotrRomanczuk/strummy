import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { enrichTempo, enrichCategory } from './helpers';

const BodySchema = z.object({
  type: z.string().optional(),
  batchSize: z.union([z.number(), z.string()]).optional(),
});

export async function POST(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async () => {
    try {
      const body = BodySchema.safeParse(await request.json());
      const type = body.success ? body.data.type : undefined;
      const batchSize = Math.min(Number(body.success && body.data.batchSize) || 50, 100);
      // Admin client: the enrichment writes song rows across all teachers. The caller is an admin (checked above).
      const supabase = createAdminClient();

      if (type === 'tempo') {
        const result = await enrichTempo(supabase, batchSize);
        return NextResponse.json(result);
      }
      if (type === 'category') {
        const result = await enrichCategory(supabase, batchSize);
        return NextResponse.json(result);
      }

      return NextResponse.json(
        { error: 'Invalid type. Use "tempo" or "category"' },
        { status: 400 }
      );
    } catch (err) {
      logger.error('[SpotifyEnrich] Error:', err);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
