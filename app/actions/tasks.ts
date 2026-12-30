'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { ACTION_UNAUTHORIZED, authorizeAction } from '@/lib/auth/action-auth';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createLogger } from '@/lib/logger';
import { UUIDPattern } from '@/schemas/CommonSchema';
import {
  PersonalTaskCreateSchema,
  PersonalTaskUpdateSchema,
  type PersonalTaskCreate,
  type PersonalTaskUpdate,
} from '@/schemas/PersonalTaskSchema';
import type { Database } from '@/types/database.types';

export type TaskRow = Database['public']['Tables']['task_management']['Row'];

/** Why an action refused; the board maps each code to its own text. */
export type TaskErrorCode = 'unauthorized' | 'demo' | 'invalid' | 'not_found' | 'failed';
export type TaskResult = { task: TaskRow } | { error: TaskErrorCode };
export type TaskDeleteResult = { deletedId: string } | { error: TaskErrorCode };

const log = createLogger('tasks');
const PAGE = '/dashboard/tasks';
const NO_ROW = 'PGRST116';

/** The caller's profile id, or the refusal code. Every write blocks demo accounts. */
async function ownerOrError(): Promise<{ profileId: string } | { error: TaskErrorCode }> {
  const auth = await authorizeAction({ name: 'tasks', write: true });
  if ('error' in auth) {
    return { error: auth.error === ACTION_UNAUTHORIZED ? 'unauthorized' : 'demo' };
  }
  return { profileId: auth.caller.profileId };
}

/** The signed-in caller's own tasks, newest first. */
export async function getTasks(): Promise<TaskRow[]> {
  const { user, profileId } = await getUserWithRolesSSR();
  if (!user || !profileId) return [];

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('task_management')
    .select('*')
    .eq('profile_id', profileId)
    .order('created_at', { ascending: false });

  if (error) {
    log.error('Error fetching tasks', { code: error.code });
    return [];
  }
  return (data ?? []) as TaskRow[];
}

/** Create a task owned by the caller; returns the new row so the board can show it at once. */
export async function createTask(input: PersonalTaskCreate): Promise<TaskResult> {
  const owner = await ownerOrError();
  if ('error' in owner) return owner;
  const parsed = PersonalTaskCreateSchema.safeParse(input);
  if (!parsed.success) return { error: 'invalid' };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('task_management')
    .insert({ ...parsed.data, profile_id: owner.profileId })
    .select('*')
    .single();
  if (error || !data) {
    log.error('Error creating task', { code: error?.code });
    return { error: 'failed' };
  }

  revalidatePath(PAGE);
  return { task: data as TaskRow };
}

/** Change the caller's own task. Another user's task reads as not found. */
export async function updateTask(id: string, updates: PersonalTaskUpdate): Promise<TaskResult> {
  const owner = await ownerOrError();
  if ('error' in owner) return owner;
  const parsed = PersonalTaskUpdateSchema.safeParse(updates);
  if (!UUIDPattern.safeParse(id).success || !parsed.success) return { error: 'invalid' };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('task_management')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('profile_id', owner.profileId)
    .select('*')
    .single();
  if (error?.code === NO_ROW) return { error: 'not_found' };
  if (error || !data) {
    log.error('Error updating task', { code: error?.code });
    return { error: 'failed' };
  }

  revalidatePath(PAGE);
  return { task: data as TaskRow };
}

/** Delete the caller's own task. Another user's task reads as not found. */
export async function deleteTask(id: string): Promise<TaskDeleteResult> {
  const owner = await ownerOrError();
  if ('error' in owner) return owner;
  if (!UUIDPattern.safeParse(id).success) return { error: 'invalid' };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('task_management')
    .delete()
    .eq('id', id)
    .eq('profile_id', owner.profileId)
    .select('id');
  if (error) {
    log.error('Error deleting task', { code: error.code });
    return { error: 'failed' };
  }
  if (!data?.length) return { error: 'not_found' };

  revalidatePath(PAGE);
  return { deletedId: id };
}
