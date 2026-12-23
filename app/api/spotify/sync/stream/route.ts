import { createTypedClient } from '@/lib/supabase/typed-server';
import { withApiAuth } from '@/lib/auth/withApiAuth';
import { logger } from '@/lib/logger';
import { searchSongsWithAI } from '@/lib/services/enhanced-spotify-search';
import type { Database } from '@/types/database.types';
import { matchColumnsFromTrack } from '@/app/api/spotify/spotify-match.helpers';

type DatabaseSong = Database['public']['Tables']['songs']['Row'];

// Store active sync sessions
const activeSyncs = new Map<string, AbortController>();

/** Stream a sync of songs against Spotify as server-sent events. Admin only. */
export async function POST(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, ({ user }) =>
    streamSync(request, user.id)
  );
}

async function streamSync(request: Request, userId: string) {
  const supabase = await createTypedClient();

  // Parse request body
  const body = await request.json();
  const {
    songIds,
    enableAI = true,
    force = false,
    minConfidence = 70,
  } = body as {
    songIds?: string[];
    enableAI?: boolean;
    force?: boolean;
    minConfidence?: number;
  };

  // Create abort controller for this sync session
  const syncId = `${userId}-${Date.now()}`;
  const abortController = new AbortController();
  activeSyncs.set(syncId, abortController);

  // Set up SSE stream
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (data: Record<string, unknown>) => {
        const message = `data: ${JSON.stringify(data)}\n\n`;
        controller.enqueue(encoder.encode(message));
      };

      try {
        // Send initial event with sync ID
        sendEvent({ type: 'init', syncId });

        // Fetch songs
        let queryBuilder = supabase.from('songs').select('*').is('deleted_at', null);

        if (songIds && songIds.length > 0) {
          queryBuilder = queryBuilder.in('id', songIds);
        } else if (!force) {
          queryBuilder = queryBuilder.is('spotify_link_url', null);
        }

        const { data: songs, error } = await queryBuilder;

        if (error) {
          logger.error('Spotify sync stream: failed to load songs:', error);
          sendEvent({ type: 'error', error: 'Failed to load songs' });
          controller.close();
          activeSyncs.delete(syncId);
          return;
        }

        if (!songs || songs.length === 0) {
          sendEvent({
            type: 'complete',
            results: {
              total: 0,
              updated: 0,
              failed: 0,
              skipped: 0,
              pending: 0,
              message: 'No songs found to process',
            },
          });
          controller.close();
          activeSyncs.delete(syncId);
          return;
        }

        sendEvent({
          type: 'start',
          total: songs.length,
        });

        const results = {
          total: songs.length,
          updated: 0,
          failed: 0,
          skipped: 0,
          pending: 0,
          errors: [] as string[],
          aiMatches: 0,
          totalQueries: 0,
          averageConfidence: 0,
        };

        // Process songs with AI-enhanced search
        const searchResults = await searchSongsWithAI(
          songs as DatabaseSong[],
          {
            maxQueries: 8,
            minConfidenceScore: minConfidence,
            includePartialMatches: true,
            enableAIAnalysis: enableAI,
          },
          // Progress callback
          (progress) => {
            if (abortController.signal.aborted) {
              throw new Error('Sync cancelled by user');
            }

            sendEvent({
              type: 'progress',
              completed: progress.completed,
              total: progress.total,
              currentSong: progress.current?.song?.title,
              percentage: Math.round((progress.completed / progress.total) * 100),
            });
          }
        );

        // Check if aborted
        if (abortController.signal.aborted) {
          sendEvent({ type: 'cancelled', message: 'Sync cancelled by user' });
          controller.close();
          activeSyncs.delete(syncId);
          return;
        }

        // Process results and update database
        for (let i = 0; i < searchResults.length; i++) {
          if (abortController.signal.aborted) {
            sendEvent({ type: 'cancelled', message: 'Sync cancelled by user' });
            controller.close();
            activeSyncs.delete(syncId);
            return;
          }

          const searchResult = searchResults[i];
          const { song, match } = searchResult;
          results.totalQueries += searchResult.queriesUsed;

          try {
            const track = match.track || match.spotifyTrack;

            if (match.confidence >= 85 && track) {
              // High confidence match - auto-update
              const updateData: {
                spotify_link_url: string;
                duration_ms: number;
                release_year: number | null;
                author?: string;
                cover_image_url?: string;
                updated_at: string;
              } = {
                spotify_link_url: track.external_urls.spotify,
                duration_ms: track.duration_ms,
                release_year: track.album.release_date
                  ? parseInt(track.album.release_date.split('-')[0])
                  : null,
                updated_at: new Date().toISOString(),
              };

              // Set author from Spotify artist
              const artistName = track.artists?.[0]?.name;
              if (artistName) {
                updateData.author = artistName;
              }

              const imageUrl = track.album.images[0]?.url;
              if (imageUrl) {
                updateData.cover_image_url = imageUrl;
              }

              const { error: updateError } = await supabase
                .from('songs')
                .update(updateData)
                .eq('id', song.id);

              if (updateError) {
                results.failed++;
                logger.error('Spotify sync stream: song update failed:', updateError);
                results.errors.push(`Failed to update ${song.title}`);
                sendEvent({
                  type: 'song_failed',
                  songId: song.id,
                  title: song.title,
                  error: 'Failed to update song',
                });
              } else {
                results.updated++;
                results.aiMatches++;
                sendEvent({
                  type: 'song_updated',
                  songId: song.id,
                  title: song.title,
                  spotifyTrack: track.name,
                  confidence: match.confidence,
                });
              }
            } else if (match.confidence >= 20 && track) {
              // Store for manual review
              const { data: existingMatch } = await supabase
                .from('spotify_matches')
                .select('id')
                .eq('song_id', song.id)
                .eq('status', 'pending')
                .single();

              if (!existingMatch) {
                const { error: insertError } = await supabase.from('spotify_matches').insert({
                  song_id: song.id,
                  ...matchColumnsFromTrack(track),
                  confidence_score: match.confidence,
                  search_query: match.searchQuery || `${song.title} ${song.author}`,
                  match_reason: match.reason || 'AI-powered fuzzy match',
                  status: 'pending',
                });

                if (insertError) {
                  logger.error('Spotify sync stream: storing a pending match failed:', insertError);
                  results.failed++;
                  sendEvent({
                    type: 'song_failed',
                    songId: song.id,
                    title: song.title,
                    error: 'Failed to store pending match',
                  });
                } else {
                  results.pending++;
                  sendEvent({
                    type: 'song_pending',
                    songId: song.id,
                    title: song.title,
                    spotifyTrack: track.name,
                    confidence: match.confidence,
                  });
                }
              } else {
                results.pending++;
                sendEvent({
                  type: 'song_pending',
                  songId: song.id,
                  title: song.title,
                  message: 'Already has pending match',
                });
              }
            } else {
              results.skipped++;
              sendEvent({
                type: 'song_skipped',
                songId: song.id,
                title: song.title,
                reason: match.reason,
                confidence: match.confidence,
              });
            }
          } catch (e: unknown) {
            logger.error('Spotify sync stream: song processing failed:', e);
            results.failed++;
            results.errors.push(`Error updating ${song.title}`);
            sendEvent({
              type: 'song_failed',
              songId: song.id,
              title: song.title,
              error: 'Error updating song',
            });
          }
        }

        // Calculate final statistics
        const confidenceScores = searchResults.map((r) => r.match.confidence).filter((c) => c > 0);
        results.averageConfidence =
          confidenceScores.length > 0
            ? Math.round(confidenceScores.reduce((sum, c) => sum + c, 0) / confidenceScores.length)
            : 0;

        // Send completion event
        sendEvent({
          type: 'complete',
          results,
        });

        controller.close();
        activeSyncs.delete(syncId);
      } catch (error) {
        logger.error('Spotify sync stream failed:', error);
        sendEvent({ type: 'error', error: 'Sync failed' });
        controller.close();
        activeSyncs.delete(syncId);
      }
    },
    cancel() {
      activeSyncs.delete(syncId);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

// Cancel endpoint
export async function DELETE(request: Request) {
  return withApiAuth(request, { requiredRole: 'admin' }, async ({ user }) => {
    const url = new URL(request.url);
    const syncId = url.searchParams.get('syncId');

    if (!syncId) {
      return new Response(JSON.stringify({ error: 'syncId required' }), { status: 400 });
    }

    // A sync id is `<auth id>-<timestamp>` (see POST): callers stop only their own.
    const controller = syncId.startsWith(`${user.id}-`) ? activeSyncs.get(syncId) : undefined;
    if (controller) {
      controller.abort();
      activeSyncs.delete(syncId);
      return new Response(JSON.stringify({ success: true, message: 'Sync cancelled' }));
    }

    return new Response(JSON.stringify({ error: 'Sync not found' }), { status: 404 });
  });
}
