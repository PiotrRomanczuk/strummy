import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { SongExportSchema } from '@/schemas/SongSchema';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';

/** Quoted cell; a leading = + - @ is neutralised so a spreadsheet does not run it as a formula. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  return withApiAuth(req, { requiredRole: 'admin' }, async () => {
    try {
      const { searchParams } = new URL(req.url);
      const supabase = await createClient();

      // Parse export parameters
      const format = searchParams.get('format') || 'json';
      const level = searchParams.get('level');
      const key = searchParams.get('key');
      const author = searchParams.get('author');
      const includeLessons = searchParams.get('includeLessons') === 'true';
      const includeAudioUrls = searchParams.get('includeAudioUrls') === 'true';

      // Validate export parameters
      const exportParams = {
        format: format as 'json' | 'csv' | 'pdf',
        filters: {
          level: level || undefined,
          key: key || undefined,
          author: author || undefined,
        },
        include_lessons: includeLessons,
        include_audio_urls: includeAudioUrls,
      };

      const parseResult = SongExportSchema.safeParse(exportParams);
      if (!parseResult.success) {
        return NextResponse.json(
          { error: 'Invalid export parameters', details: parseResult.error },
          { status: 400 }
        );
      }

      // Build query
      let query = supabase
        .from('songs')
        .select(
          'id, title, author, level, key, chords, audio_files, gallery_images, cover_image_url, youtube_url, ultimate_guitar_link, spotify_link_url, tiktok_short_url, lyrics_with_chords, short_title, notes, category, capo_fret, strumming_pattern, tempo, time_signature, duration_ms, release_year, search_vector, deleted_at, created_at, updated_at'
        );

      // The bin is not part of the library.
      query = query.is('deleted_at', null);

      // Apply filters
      if (level) query = query.eq('level', level);
      if (key) query = query.eq('key', key);
      if (author) query = query.ilike('author', `%${author}%`);

      // Execute query
      const { data: songs, error } = await query.order('title', { ascending: true });

      if (error) {
        logger.error('Error fetching songs for export:', error);
        return NextResponse.json({ error: 'Failed to export songs' }, { status: 500 });
      }

      // Process songs based on format
      let exportData: string;
      let contentType: string;
      let filename: string;

      switch (format) {
        case 'json':
          exportData = JSON.stringify(songs, null, 2);
          contentType = 'application/json';
          filename = 'songs.json';
          break;

        case 'csv': {
          const csvHeaders = [
            'title',
            'author',
            'level',
            'key',
            'chords',
            'ultimate_guitar_link',
            'created_at',
          ];
          const csvData =
            songs?.map((song: Record<string, unknown>) =>
              csvHeaders
                .map((header) => {
                  const value = song[header];
                  return typeof value === 'string' ? csvCell(value) : value;
                })
                .join(',')
            ) || [];
          exportData = [csvHeaders.join(','), ...csvData].join('\n');
          contentType = 'text/csv';
          filename = 'songs.csv';
          break;
        }

        case 'pdf':
          // For PDF, we'll return a JSON response with the data
          // The frontend can handle PDF generation
          exportData = JSON.stringify({
            songs,
            metadata: {
              total: songs?.length || 0,
              exported_at: new Date().toISOString(),
              filters: exportParams.filters,
            },
          });
          contentType = 'application/json';
          filename = 'songs.pdf';
          break;

        default:
          return NextResponse.json({ error: 'Unsupported format' }, { status: 400 });
      }

      // Return the export data
      return new NextResponse(exportData, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    } catch (error) {
      logger.error('Error in song export API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
