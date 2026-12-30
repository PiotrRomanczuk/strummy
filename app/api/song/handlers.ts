// Pure functions for song API business logic - testable without Next.js dependencies

import type { Song } from '@/components/songs/types';
import { SongInputSchema, SongDraftSchema } from '@/schemas/SongSchema';
import { ZodError } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/lib/logger';
import { songChangeRefusal } from '@/lib/access/song-author';
import { mapSupabaseError } from '@/lib/api/errors';
import { validateMutationPermission } from '@/lib/auth/permissions';
import { applySortAndPagination } from '@/lib/database/query-helpers';
import { containsFilter } from '@/lib/supabase/filter-pattern';
import type { TablesInsert } from '@/types/database.types';

// Re-export so existing imports from this module continue to work
export { validateMutationPermission } from '@/lib/auth/permissions';

export interface SongQueryParams {
  level?: string;
  key?: string;
  author?: string;
  search?: string;
  category?: string;
  /** Restrict to these song ids (the songs-list technique filter resolves its ids first). */
  ids?: string[];
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: string;
}

export interface SongResponse {
  songs: Song[];
  count?: number;
}

export interface SongError {
  error: string;
  status: number;
}

export type SongResult = SongResponse | SongError;

export interface AuthResult {
  user: { id: string } | null;
  profile: { isAdmin?: boolean; isTeacher?: boolean } | null;
  error?: string;
}

/**
 * Validate sort field to prevent injection
 */
function validateSortField(sortBy?: string): string {
  const validSortFields = ['created_at', 'updated_at', 'title', 'author', 'level', 'key'];
  return validSortFields.includes(sortBy || '') ? sortBy! : 'created_at';
}

/**
 * The list's filters on a `songs` query. The counts beside the list go through here too, so a number on a chip or a
 * tab always means the songs it opens.
 */
export function applySongFilters(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  query: any,
  params: {
    level?: string;
    key?: string;
    author?: string;
    search?: string;
    category?: string;
    ids?: string[];
  }
) {
  let result = query;
  if (params.level) result = result.eq('level', params.level);
  if (params.key) result = result.eq('key', params.key);
  const author = containsFilter(['author'], params.author);
  if (author) result = result.or(author);
  if (params.category) result = result.eq('category', params.category);
  const search = containsFilter(['title'], params.search);
  if (search) result = result.or(search);
  if (params.ids) result = result.in('id', params.ids);
  return result;
}

export async function getSongsHandler(
  supabase: SupabaseClient,
  user: { id: string } | null,
  profile: { isAdmin?: boolean } | null,
  query: SongQueryParams,
  // Set only by a caller that reads with the service role: RLS hides drafts
  // from a student by itself, and the in-app list must show the ones given to them.
  opts: { publishedOnly?: boolean } = {}
): Promise<SongResult> {
  if (!user) {
    return { error: 'Unauthorized', status: 401 };
  }

  const {
    level,
    key,
    author,
    search,
    category,
    ids,
    page = 1,
    limit = 50,
    sortBy = 'created_at',
    sortOrder = 'desc',
  } = query;

  const validatedSortBy = validateSortField(sortBy);
  let dbQuery = supabase.from('songs').select('*', { count: 'exact' });

  // Filter out soft-deleted songs
  dbQuery = dbQuery.is('deleted_at', null);

  if (opts.publishedOnly) dbQuery = dbQuery.eq('is_draft', false);

  dbQuery = applySongFilters(dbQuery, { level, key, author, search, category, ids });
  dbQuery = applySortAndPagination(dbQuery, validatedSortBy, sortOrder, page, limit);

  const { data: songs, error, count } = await dbQuery;

  if (error) {
    return { error: error.message, status: 500 };
  }

  return { songs: songs || [], count: count ?? undefined, status: 200 };
}

export async function createSongHandler(
  supabase: SupabaseClient,
  user: { id: string } | null,
  profile: { isAdmin?: boolean; isTeacher?: boolean; profileId?: string } | null,
  body: unknown
): Promise<{ song?: Song; error?: string; status: number }> {
  if (!user) {
    return { error: 'Unauthorized', status: 401 };
  }

  if (!validateMutationPermission(profile)) {
    return { error: 'Forbidden: Only teachers and admins can create songs', status: 403 };
  }

  try {
    // Check if this is a draft and use appropriate schema
    const isDraft = (body as { is_draft?: boolean })?.is_draft === true;
    const schema = isDraft ? SongDraftSchema : SongInputSchema;
    // Collapse the SongInput|SongDraft union to the table's own Insert shape:
    // postgrest-js rejects a union argument, inferring the row type from the
    // first constituent and then failing the second.
    const validatedSong: TablesInsert<'songs'> = schema.parse(body);

    const { data: song, error } = await supabase
      .from('songs')
      // The service role has no profile, so the column's default would leave no author.
      .insert({ ...validatedSong, created_by: profile?.profileId ?? null })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        return {
          error: 'A song with this title and author already exists',
          status: 409,
        };
      }
      logger.error('Supabase insert error', error);
      return { error: error.message, status: 500 };
    }

    return { song, status: 201 };
  } catch (err) {
    if (err instanceof ZodError) {
      const fieldErrors = err.flatten().fieldErrors;
      return {
        error: `Validation failed: ${JSON.stringify(fieldErrors)}`,
        status: 422,
      };
    }
    return { error: 'Internal server error', status: 500 };
  }
}

export async function updateSongHandler(
  supabase: SupabaseClient,
  user: { id: string } | null,
  profile: { isAdmin?: boolean; isTeacher?: boolean; profileId?: string } | null,
  songId: string,
  body: unknown
): Promise<{ song?: Song; error?: string; status: number }> {
  if (!user) {
    return { error: 'Unauthorized', status: 401 };
  }

  if (!validateMutationPermission(profile)) {
    return {
      error: 'Forbidden: Only teachers and admins can update songs',
      status: 403,
    };
  }

  try {
    // Check if this is a draft and use appropriate schema
    const isDraft = (body as { is_draft?: boolean })?.is_draft === true;
    const schema = isDraft ? SongDraftSchema : SongInputSchema;
    const validatedSong = schema.parse(body);

    const refusal = await songChangeRefusal(supabase, songId, profile ?? {});
    if (refusal) return refusal;

    const updateData = {
      ...validatedSong,
      updated_at: new Date().toISOString(),
    };

    const { data: song, error } = await supabase
      .from('songs')
      .update(updateData)
      .eq('id', songId)
      .select()
      .single();

    if (error) {
      return { error: error.message, status: 500 };
    }

    return { song, status: 200 };
  } catch (err) {
    if (err instanceof ZodError) {
      const fieldErrors = err.flatten().fieldErrors;
      return {
        error: `Validation failed: ${JSON.stringify(fieldErrors)}`,
        status: 422,
      };
    }
    return { error: 'Internal server error', status: 500 };
  }
}

export interface CascadeInfo {
  // Number of lesson-song assignment rows soft-deleted as part of cascade
  lessonSongsDeleted: number;
  // Number of user favorite rows soft-deleted as part of cascade
  userFavoritesDeleted: number;
}

export async function deleteSongHandler(
  supabase: SupabaseClient,
  user: { id: string } | null,
  profile: { isAdmin?: boolean; isTeacher?: boolean } | null,
  songId: string
): Promise<{ success?: boolean; error?: string; status: number; cascadeInfo?: CascadeInfo }> {
  if (!user) {
    return { error: 'Unauthorized', status: 401 };
  }

  if (!validateMutationPermission(profile)) {
    return {
      error: 'Forbidden: Only teachers and admins can delete songs',
      status: 403,
    };
  }

  try {
    // Call the database function for soft delete with cascade
    const { data, error } = await supabase.rpc('soft_delete_song_with_cascade', {
      song_uuid: songId,
      user_uuid: user.id,
    });

    if (error) {
      logger.error('Database error during song deletion:', error);
      // Map rather than forward: error.message is the raw Postgres text and
      // has no business reaching a client.
      return { error: mapSupabaseError(error), status: 500 };
    }

    if (!data.success) {
      return { error: data.error, status: 400 };
    }

    return {
      success: true,
      status: 200,
      cascadeInfo: {
        lessonSongsDeleted: data.lesson_assignments_removed,
        userFavoritesDeleted: data.favorite_assignments_removed,
      },
    };
  } catch (err) {
    logger.error('Unexpected error during song deletion:', err);
    return { error: 'Internal server error', status: 500 };
  }
}
