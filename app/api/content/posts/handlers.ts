import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CreateContentPostInputSchema,
  UpdateContentPostInputSchema,
  type CreateContentPostInput,
  type UpdateContentPostInput,
} from '@/schemas/ContentPostSchema';
import type { ContentPost, ContentPlatform, ContentPostStatus } from '@/types/ContentPost';
import { canTransitionPostStatus } from '@/lib/content/post-status';
import { databaseError } from '@/lib/api/production-error-response';
import { productionError, type ProductionError } from '@/lib/content/production-errors';

export interface ListPostsFilters {
  songId?: string;
  platform?: ContentPlatform;
  status?: ContentPostStatus;
  from?: string;
  to?: string;
}

export interface PostsListResponse {
  posts: ContentPost[];
}

export interface PostResponse {
  post: ContentPost;
}

export type Result<T> = T | ProductionError;

const POST_COLUMNS = '*';

export async function listPosts(
  supabase: SupabaseClient,
  filters: ListPostsFilters
): Promise<Result<PostsListResponse>> {
  let query = supabase.from('content_posts').select(POST_COLUMNS);
  if (filters.songId) query = query.eq('song_id', filters.songId);
  if (filters.platform) query = query.eq('platform', filters.platform);
  if (filters.status) query = query.eq('status', filters.status);
  if (filters.from) query = query.gte('scheduled_at', filters.from);
  if (filters.to) query = query.lte('scheduled_at', filters.to);
  query = query.order('scheduled_at', { ascending: true, nullsFirst: false });

  const { data, error } = await query;
  if (error) return databaseError(error);
  return { posts: (data ?? []) as ContentPost[] };
}

export async function createPost(
  supabase: SupabaseClient,
  input: unknown
): Promise<Result<PostResponse>> {
  const result = CreateContentPostInputSchema.safeParse(input);
  if (!result.success) return productionError('invalidInput');
  const parsed: CreateContentPostInput = result.data;

  const { data, error } = await supabase
    .from('content_posts')
    .insert(parsed)
    .select(POST_COLUMNS)
    .single();
  if (error) return databaseError(error);
  return { post: data as ContentPost };
}

export async function getPost(supabase: SupabaseClient, id: string): Promise<Result<PostResponse>> {
  const { data, error } = await supabase
    .from('content_posts')
    .select(POST_COLUMNS)
    .eq('id', id)
    .single();
  if (error) return databaseError(error);
  return { post: data as ContentPost };
}

export async function updatePost(
  supabase: SupabaseClient,
  id: string,
  input: unknown
): Promise<Result<PostResponse>> {
  const result = UpdateContentPostInputSchema.safeParse(input);
  if (!result.success) return productionError('invalidInput');
  const parsed: UpdateContentPostInput = result.data;

  if (parsed.status) {
    const { data: current } = await supabase
      .from('content_posts')
      .select('status')
      .eq('id', id)
      .single();
    if (current && !canTransitionPostStatus(current.status as ContentPostStatus, parsed.status)) {
      return productionError('invalidTransition');
    }
  }

  const update: Record<string, unknown> = { ...parsed };
  if (parsed.status === 'published' && !parsed.published_at) {
    update.published_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from('content_posts')
    .update(update)
    .eq('id', id)
    .select(POST_COLUMNS)
    .single();
  if (error) return databaseError(error);
  return { post: data as ContentPost };
}

export async function deletePost(
  supabase: SupabaseClient,
  id: string
): Promise<Result<{ success: true }>> {
  const { error } = await supabase.from('content_posts').delete().eq('id', id);
  if (error) return databaseError(error);
  return { success: true };
}
