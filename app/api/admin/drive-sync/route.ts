import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { syncDriveVideosToSongs } from '@/lib/services/drive-video-sync';
import { withApiAuth, type WithApiAuthOptions } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';

const log = createLogger('DriveSyncAPI');

/** Admin only: the folder it reads is the owner's. The gate refuses a demo account on POST. */
const ADMIN: WithApiAuthOptions = { requiredRole: 'admin' };

/**
 * GET /api/admin/drive-sync?folder=07_Guitar+Videos&folderId=xxx
 * Preview matches (dry run). Returns match results without inserting.
 */
export async function GET(request: NextRequest) {
  return withApiAuth(request, ADMIN, ({ user }) => previewSync(request, user.id));
}

async function previewSync(request: NextRequest, userId: string) {
  try {
    const { searchParams } = new URL(request.url);
    const folderName = searchParams.get('folder') || undefined;
    const folderId = searchParams.get('folderId') || undefined;

    const adminClient = createAdminClient();
    const result = await syncDriveVideosToSongs({
      folderName,
      folderId,
      dryRun: true,
      uploadedByUserId: userId,
      supabase: adminClient,
    });

    return NextResponse.json({
      preview: true,
      totalFiles: result.totalFiles,
      matched: result.matched,
      reviewQueue: result.reviewQueue,
      unmatched: result.unmatched,
      skipped: result.skipped,
      duplicates:
        result.duplicates?.map((d) => ({
          filename: d.driveFile.name,
          driveFileId: d.driveFile.id,
          existingSongVideo: d.existingSongVideo,
        })) || [],
      results: result.results.map((r) => ({
        filename: r.driveFile.name,
        driveFileId: r.driveFile.id,
        parsed: r.parsed,
        status: r.status,
        bestMatch: r.bestMatch
          ? {
              songId: r.bestMatch.song.id,
              title: r.bestMatch.song.title,
              author: r.bestMatch.song.author,
              score: r.bestMatch.score,
            }
          : null,
        runnerUp: r.runnerUp
          ? {
              songId: r.runnerUp.song.id,
              title: r.runnerUp.song.title,
              author: r.runnerUp.song.author,
              score: r.runnerUp.score,
            }
          : null,
      })),
    });
  } catch (error) {
    log.error('Drive sync preview failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/admin/drive-sync
 * Execute sync with bulk actions support.
 * Body can include:
 * - { action: 'accept-selected', overrides: { driveFileId: songId } }
 * - { action: 'accept-high-scores' }
 * - { action: 'skip', driveFileIds: [id1, id2] }
 * - Or default sync without action
 */
export async function POST(request: NextRequest) {
  return withApiAuth(request, ADMIN, ({ user }) => runSync(request, user.id));
}

async function runSync(request: NextRequest, userId: string) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = (body.action as string) || undefined;
    const overrides = (body.overrides as Record<string, string>) || undefined;
    const driveFileIds = (body.driveFileIds as string[]) || undefined;
    const folderName = (body.folder as string) || undefined;
    const folderId = (body.folderId as string) || undefined;

    const adminClient = createAdminClient();

    // Handle specific actions
    if (action === 'accept-selected' && overrides) {
      // Accept selected videos with manual overrides
      const result = await syncDriveVideosToSongs({
        folderName,
        folderId,
        dryRun: false,
        uploadedByUserId: userId,
        supabase: adminClient,
        overrides,
      });

      log.info('Accepted selected videos', {
        inserted: result.inserted,
        count: Object.keys(overrides).length,
      });

      return NextResponse.json({
        success: true,
        inserted: result.inserted,
        action: 'accept-selected',
      });
    }

    if (action === 'accept-high-scores') {
      // Run dry-run to get results
      const dryRunResult = await syncDriveVideosToSongs({
        folderName,
        folderId,
        dryRun: true,
        uploadedByUserId: userId,
        supabase: adminClient,
      });

      // Filter high-score matches (70+)
      const highScoreOverrides: Record<string, string> = {};
      dryRunResult.results
        .filter((r) => r.status === 'review_queue' && r.bestMatch && r.bestMatch.score >= 70)
        .forEach((r) => {
          if (r.bestMatch) {
            highScoreOverrides[r.driveFile.id] = r.bestMatch.song.id;
          }
        });

      if (Object.keys(highScoreOverrides).length === 0) {
        return NextResponse.json({
          success: true,
          inserted: 0,
          action: 'accept-high-scores',
          message: 'No high-score videos to accept',
        });
      }

      // Accept high-score matches
      const result = await syncDriveVideosToSongs({
        folderName,
        folderId,
        dryRun: false,
        uploadedByUserId: userId,
        supabase: adminClient,
        overrides: highScoreOverrides,
      });

      log.info('Accepted high-score videos', {
        inserted: result.inserted,
        count: Object.keys(highScoreOverrides).length,
      });

      return NextResponse.json({
        success: true,
        inserted: result.inserted,
        action: 'accept-high-scores',
      });
    }

    if (action === 'skip' && driveFileIds) {
      // Skip videos (no-op for now, just acknowledge)
      // In a more complete implementation, we could track skipped videos in a separate table
      log.info('Skipped videos', { count: driveFileIds.length, driveFileIds });

      return NextResponse.json({
        success: true,
        skipped: driveFileIds.length,
        action: 'skip',
        message: 'Videos marked as skipped',
      });
    }

    // Default sync without action
    const result = await syncDriveVideosToSongs({
      folderName,
      folderId,
      dryRun: false,
      uploadedByUserId: userId,
      supabase: adminClient,
      overrides,
    });

    log.info('Drive sync completed', {
      inserted: result.inserted,
      matched: result.matched,
      reviewQueue: result.reviewQueue,
      unmatched: result.unmatched,
    });

    return NextResponse.json({
      success: true,
      totalFiles: result.totalFiles,
      matched: result.matched,
      inserted: result.inserted,
      reviewQueue: result.reviewQueue,
      unmatched: result.unmatched,
      skipped: result.skipped,
    });
  } catch (error) {
    log.error('Drive sync execution failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
