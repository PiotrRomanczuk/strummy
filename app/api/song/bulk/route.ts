import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import {
  SongInputSchema,
  SongImportSchema,
  SongImportValidationSchema,
} from '@/schemas/SongSchema';
import { TEST_ACCOUNT_MUTATION_ERROR, isDemoMutationBlocked } from '@/lib/auth/test-account-guard';
import { NOT_YOUR_SONG } from '@/lib/access/song-author';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { BulkDeleteIdsSchema, softDeleteSongs } from '@/lib/services/song-soft-delete';

export async function POST(request: NextRequest) {
  return withApiAuth(request, { allowApiKey: true }, async ({ roles, flags }) => {
    try {
      const supabase = await createClient();
      const body = await request.json();

      if (isDemoMutationBlocked(flags.isDevelopment)) {
        return NextResponse.json({ error: TEST_ACCOUNT_MUTATION_ERROR }, { status: 403 });
      }

      if (!roles.isAdmin && !roles.isTeacher) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      // Check if this is a validation-only request
      const isValidationOnly = body.validate_only === true;

      // Use appropriate schema based on validation mode
      const schema = isValidationOnly ? SongImportValidationSchema : SongImportSchema;
      const parseResult = schema.safeParse(body);

      if (!parseResult.success) {
        return NextResponse.json(
          { error: 'Invalid import data', details: parseResult.error },
          { status: 400 }
        );
      }

      const { songs, overwrite = false, validate_only = false } = parseResult.data;

      if (validate_only) {
        // Only validate songs without importing
        const validationResults = songs.map((song, index) => {
          const result = SongInputSchema.safeParse(song);
          return {
            index,
            valid: result.success,
            errors: result.success ? null : result.error.issues,
          };
        });

        const validCount = validationResults.filter((r) => r.valid).length;
        const invalidCount = validationResults.filter((r) => !r.valid).length;

        return NextResponse.json({
          validation_results: validationResults,
          summary: {
            total: songs.length,
            valid: validCount,
            invalid: invalidCount,
          },
        });
      }

      // Import songs
      const results = [];
      let successCount = 0;
      let errorCount = 0;

      for (const song of songs) {
        try {
          // Check if song already exists (by title)
          const { data: existingSong } = await supabase
            .from('songs')
            .select('id')
            .eq('title', song.title)
            .single();

          if (existingSong && !overwrite) {
            results.push({
              title: song.title,
              status: 'skipped',
              reason: 'Song already exists and overwrite is false',
            });
            continue;
          }

          if (existingSong && overwrite) {
            // Update existing song
            const { data, error } = await supabase
              .from('songs')
              .update({
                ...song,
                updated_at: new Date().toISOString(),
              })
              .eq('id', existingSong.id)
              .select()
              .maybeSingle();

            if (error) {
              results.push({ title: song.title, status: 'error', error: error.message });
              errorCount++;
            } else if (!data) {
              // It exists (read above), so RLS refused: another teacher's song.
              results.push({ title: song.title, status: 'error', error: NOT_YOUR_SONG });
              errorCount++;
            } else {
              results.push({ title: song.title, status: 'updated', data });
              successCount++;
            }
          } else {
            // Insert new song
            const { data, error } = await supabase.from('songs').insert(song).select().single();

            if (error) {
              results.push({ title: song.title, status: 'error', error: error.message });
              errorCount++;
            } else {
              results.push({ title: song.title, status: 'created', data });
              successCount++;
            }
          }
        } catch {
          results.push({
            title: song.title,
            status: 'error',
            error: 'Unexpected error during import',
          });
          errorCount++;
        }
      }

      return NextResponse.json({
        results,
        summary: {
          total: songs.length,
          success: successCount,
          error: errorCount,
        },
      });
    } catch (error) {
      logger.error('Error in bulk song import API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}

export async function DELETE(request: NextRequest) {
  return withApiAuth(request, { requiredRole: 'admin' }, async ({ user }) => {
    const parsed = BulkDeleteIdsSchema.safeParse(
      new URL(request.url).searchParams.get('ids')?.split(',') ?? []
    );
    if (!parsed.success) {
      return NextResponse.json({ error: 'Song IDs must be 1 to 100 valid ids' }, { status: 400 });
    }

    try {
      const { deletedCount, refused } = await softDeleteSongs(
        await createClient(),
        parsed.data,
        user.id
      );
      return NextResponse.json({
        success: refused.length === 0,
        deleted_count: deletedCount,
        refused,
      });
    } catch (error) {
      logger.error('Error in bulk song delete API:', error);
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
  });
}
