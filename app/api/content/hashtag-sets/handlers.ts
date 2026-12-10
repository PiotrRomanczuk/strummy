import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CreateHashtagSetInputSchema,
  UpdateHashtagSetInputSchema,
} from '@/schemas/HashtagSetSchema';
import type { HashtagSet } from '@/types/HashtagSet';
import { databaseError } from '@/lib/api/production-error-response';
import { productionError, type ProductionError } from '@/lib/content/production-errors';

export type Result<T> = T | ProductionError;

export interface HashtagSetsResponse {
  hashtagSets: HashtagSet[];
}
export interface HashtagSetResponse {
  hashtagSet: HashtagSet;
}

export async function listHashtagSets(
  supabase: SupabaseClient
): Promise<Result<HashtagSetsResponse>> {
  const { data, error } = await supabase
    .from('hashtag_sets')
    .select('*')
    .order('name', { ascending: true });
  if (error) return databaseError(error);
  return { hashtagSets: (data ?? []) as HashtagSet[] };
}

export async function createHashtagSet(
  supabase: SupabaseClient,
  input: unknown
): Promise<Result<HashtagSetResponse>> {
  const parsed = CreateHashtagSetInputSchema.safeParse(input);
  if (!parsed.success) return productionError('invalidInput');
  const { data, error } = await supabase
    .from('hashtag_sets')
    .insert(parsed.data)
    .select('*')
    .single();
  if (error) return databaseError(error);
  return { hashtagSet: data as HashtagSet };
}

export async function updateHashtagSet(
  supabase: SupabaseClient,
  id: string,
  input: unknown
): Promise<Result<HashtagSetResponse>> {
  const parsed = UpdateHashtagSetInputSchema.safeParse(input);
  if (!parsed.success) return productionError('invalidInput');
  const { data, error } = await supabase
    .from('hashtag_sets')
    .update(parsed.data)
    .eq('id', id)
    .select('*')
    .single();
  if (error) return databaseError(error);
  return { hashtagSet: data as HashtagSet };
}

export async function deleteHashtagSet(
  supabase: SupabaseClient,
  id: string
): Promise<Result<{ success: true }>> {
  const { error } = await supabase.from('hashtag_sets').delete().eq('id', id);
  if (error) return databaseError(error);
  return { success: true };
}
