'use server';

import { createClient } from '@/lib/supabase/server';
import { runAction } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { containsFilter } from '@/lib/supabase/filter-pattern';
import type { AIGeneration, AIGenerationFilters } from '@/types/ai-generation';

const log = createLogger('ai-history');

const DEFAULT_PAGE_SIZE = 20;
const STAFF = ['admin', 'teacher'] as const;
/** The profile behind the row, for the admin, whose list holds everybody's generations. */
const WITH_AUTHOR = '*, author:profiles!ai_generations_profile_id_fkey(full_name, email)';

type GenerationList = { data: AIGeneration[]; total: number; error?: string };
type MutationResult = { success: boolean; error?: string };

const emptyList = (error: string): GenerationList => ({ data: [], total: 0, error });
const failure = (error: string): MutationResult => ({ success: false, error });

/** Own generations for a teacher, everybody's (with the author) for an admin; RLS decides. */
export async function getAIGenerations(filters: AIGenerationFilters = {}): Promise<GenerationList> {
  return runAction(
    { name: 'getAIGenerations', roles: STAFF },
    ({ isAdmin }) => listGenerations(filters, isAdmin),
    emptyList
  );
}

async function listGenerations(
  filters: AIGenerationFilters,
  isAdmin: boolean
): Promise<GenerationList> {
  const supabase = await createClient();
  const pageSize = filters.pageSize ?? DEFAULT_PAGE_SIZE;
  const from = (filters.page ?? 0) * pageSize;

  let query = supabase
    .from('ai_generations')
    .select(isAdmin ? WITH_AUTHOR : '*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + pageSize - 1);

  if (filters.generationType) query = query.eq('generation_type', filters.generationType);
  if (filters.isStarred !== undefined) query = query.eq('is_starred', filters.isStarred);
  if (filters.isSuccessful !== undefined) query = query.eq('is_successful', filters.isSuccessful);
  const search = containsFilter(['output_content'], filters.search);
  if (search) query = query.or(search);

  const { data, count, error } = await query;
  if (error) {
    log.error('Listing generations failed', { code: error.code });
    return emptyList('Failed to load generations');
  }
  return { data: (data ?? []) as unknown as AIGeneration[], total: count ?? 0 };
}

/** Only the author stars a generation: an admin sees the others' but does not change them. */
export async function toggleAIGenerationStar(id: string): Promise<MutationResult> {
  return runAction(
    { name: 'toggleAIGenerationStar', roles: STAFF, write: true },
    () => toggleStar(id),
    failure
  );
}

async function toggleStar(id: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase
    .from('ai_generations')
    .select('is_starred')
    .eq('id', id)
    .maybeSingle();
  if (readError) return writeFailure('Reading the star failed', readError.code);
  if (!existing) return failure('Not found');

  const { data: changed, error } = await supabase
    .from('ai_generations')
    .update({ is_starred: !existing.is_starred })
    .eq('id', id)
    .select('id');
  if (error) return writeFailure('Starring a generation failed', error.code);
  return changed.length > 0 ? { success: true } : failure('Not found');
}

export async function deleteAIGeneration(id: string): Promise<MutationResult> {
  return runAction(
    { name: 'deleteAIGeneration', roles: STAFF, write: true },
    () => deleteGeneration(id),
    failure
  );
}

async function deleteGeneration(id: string): Promise<MutationResult> {
  const supabase = await createClient();
  const { data: deleted, error } = await supabase
    .from('ai_generations')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) return writeFailure('Deleting a generation failed', error.code);
  return deleted.length > 0 ? { success: true } : failure('Not found');
}

function writeFailure(message: string, code: string): MutationResult {
  log.error(message, { code });
  return failure('Failed to save the change');
}
