import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CreateContentPostMetricInputSchema,
  type CreateContentPostMetricInput,
} from '@/schemas/ContentPostSchema';
import type { ContentPost } from '@/types/ContentPost';
import type { ContentPostMetric } from '@/types/ContentPostMetric';
import { computeEngagementRate } from '@/lib/content/engagement';
import { databaseError } from '@/lib/api/production-error-response';
import { productionError, type ProductionError } from '@/lib/content/production-errors';

export interface MetricsResponse {
  metric: ContentPostMetric;
  post: ContentPost;
}

export type Result<T> = T | ProductionError;

export async function appendMetric(
  supabase: SupabaseClient,
  postId: string,
  input: unknown
): Promise<Result<MetricsResponse>> {
  const result = CreateContentPostMetricInputSchema.safeParse(input);
  if (!result.success) return productionError('invalidInput');
  const parsed: CreateContentPostMetricInput = result.data;

  const captured = parsed.captured_at ?? new Date().toISOString();
  const engagement = computeEngagementRate({
    views: parsed.views_count,
    likes: parsed.likes_count,
    comments: parsed.comments_count,
    shares: parsed.shares_count,
    saves: parsed.saves_count,
  });

  const { data: metric, error: insertErr } = await supabase
    .from('content_post_metrics')
    .insert({
      post_id: postId,
      captured_at: captured,
      views_count: parsed.views_count,
      likes_count: parsed.likes_count,
      comments_count: parsed.comments_count,
      shares_count: parsed.shares_count,
      saves_count: parsed.saves_count,
      notes: parsed.notes ?? null,
    })
    .select('*')
    .single();
  if (insertErr) return databaseError(insertErr);

  const { data: post, error: updateErr } = await supabase
    .from('content_posts')
    .update({
      views_count: parsed.views_count,
      likes_count: parsed.likes_count,
      comments_count: parsed.comments_count,
      shares_count: parsed.shares_count,
      saves_count: parsed.saves_count,
      engagement_rate: engagement,
      metrics_updated_at: captured,
    })
    .eq('id', postId)
    .select('*')
    .single();
  if (updateErr) return databaseError(updateErr);

  return { metric: metric as ContentPostMetric, post: post as ContentPost };
}
