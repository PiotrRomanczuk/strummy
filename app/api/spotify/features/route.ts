import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAudioFeatures } from '@/lib/spotify';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

interface AudioFeaturesResponse {
  error?: { message: string; status: number };
  key: number;
  mode: number;
  tempo: number;
  time_signature: number;
  duration_ms: number;
}

/** A Spotify id is base62 (22 characters in practice); it goes into a Spotify URL. */
const SpotifyIdSchema = z.string().regex(/^[A-Za-z0-9]{1,64}$/);

/** Audio features of one Spotify track. Admin and teacher. */
export async function GET(request: Request) {
  return withApiAuth(request, { requiredRole: ['admin', 'teacher'] }, async () => {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Query parameter "id" is required' }, { status: 400 });
    }
    const parsedId = SpotifyIdSchema.safeParse(id);
    if (!parsedId.success) {
      return NextResponse.json({ error: 'Invalid Spotify track id' }, { status: 400 });
    }

    try {
      const features = (await getAudioFeatures(parsedId.data)) as AudioFeaturesResponse;

      if (features.error) {
        logger.error('Spotify Features API error:', features.error);
        return NextResponse.json(
          { error: 'Spotify audio features failed' },
          { status: features.error.status }
        );
      }

      return NextResponse.json({
        key: features.key,
        mode: features.mode,
        tempo: features.tempo,
        time_signature: features.time_signature,
        duration_ms: features.duration_ms,
      });
    } catch (error) {
      logger.error('Spotify Features Error:', error);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
  });
}
