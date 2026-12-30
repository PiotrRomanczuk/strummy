'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { AssignmentTemplateInputSchema, AssignmentTemplateUpdateSchema } from '@/schemas';
import { ChecklistSchema } from '@/schemas/AssignmentSchema';
import { z } from 'zod';
import { createLogger } from '@/lib/logger';
import { authorizeAssignmentAction } from '@/lib/services/assignment-action-auth';
import type { AssignmentActionError } from '@/lib/services/assignment-action-errors';

const log = createLogger('assignment-template-actions');

const STAFF = { write: true, roles: ['admin', 'teacher'] } as const;
const TEMPLATES_PATH = '/dashboard/assignments/templates';

type Failure = { error: AssignmentActionError };
type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Create a template owned by the caller (teacher/admin only). */
export async function createAssignmentTemplate(
  data: z.infer<typeof AssignmentTemplateInputSchema>
): Promise<{ templateId: string } | Failure> {
  const auth = await authorizeAssignmentAction({ ...STAFF, name: 'createAssignmentTemplate' });
  if ('error' in auth) return auth;

  const result = AssignmentTemplateInputSchema.safeParse(data);
  if (!result.success) return { error: 'invalid' };

  // teacher_id is a profile id, and the RLS WITH CHECK compares it to
  // current_profile_id(): the template always belongs to the caller.
  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from('assignment_templates')
    .insert({ ...result.data, teacher_id: auth.caller.profileId })
    .select('id')
    .single();
  if (error || !created) {
    log.error('Error creating assignment template', { code: error?.code });
    return { error: 'failed' };
  }

  revalidatePath(TEMPLATES_PATH);
  return { templateId: created.id as string };
}

/**
 * Create a reusable template from an existing assignment (teacher/admin only).
 * Copies the title, brief and checklist, with the checklist reset to unchecked:
 * a template seeds future work rather than mirrors progress. Reads the source
 * server-side (RLS-scoped) so the copy is authoritative, not client-supplied.
 */
export async function saveAssignmentAsTemplate(
  assignmentId: string
): Promise<{ templateId: string } | Failure> {
  const auth = await authorizeAssignmentAction({ ...STAFF, name: 'saveAssignmentAsTemplate' });
  if ('error' in auth) return auth;

  const supabase = await createClient();
  const { data: assignment, error: readError } = await supabase
    .from('assignments')
    .select('title, description, checklist')
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .single();
  if (readError || !assignment) return { error: 'not_found' };

  const checklist = (ChecklistSchema.safeParse(assignment.checklist).data ?? []).map((item) => ({
    ...item,
    done: false,
  }));
  return createAssignmentTemplate({
    title: assignment.title,
    description: assignment.description ?? null,
    teacher_id: auth.caller.profileId,
    checklist,
  });
}

/** Null when the caller may change the template, otherwise the refusal. */
async function ownerRefusal(
  supabase: Supabase,
  id: string,
  { profileId, isAdmin }: { profileId: string; isAdmin: boolean }
): Promise<Failure | null> {
  if (isAdmin) return null;
  const { data: template } = await supabase
    .from('assignment_templates')
    .select('teacher_id')
    .eq('id', id)
    .maybeSingle();
  // RLS hides another teacher's template, so both read as not found.
  return template && template.teacher_id === profileId ? null : { error: 'not_found' };
}

/** Update a template the caller owns (admins: any). */
export async function updateAssignmentTemplate(
  data: z.infer<typeof AssignmentTemplateUpdateSchema>
): Promise<{ templateId: string } | Failure> {
  const auth = await authorizeAssignmentAction({ ...STAFF, name: 'updateAssignmentTemplate' });
  if ('error' in auth) return auth;

  const result = AssignmentTemplateUpdateSchema.safeParse(data);
  if (!result.success) return { error: 'invalid' };

  const supabase = await createClient();
  const refusal = await ownerRefusal(supabase, result.data.id, auth.caller);
  if (refusal) return refusal;

  const { error } = await supabase
    .from('assignment_templates')
    .update(result.data)
    .eq('id', result.data.id);
  if (error) {
    log.error('Error updating assignment template', { code: error.code });
    return { error: 'failed' };
  }

  revalidatePath(TEMPLATES_PATH);
  return { templateId: result.data.id };
}

/** Delete a template the caller owns (admins: any). */
export async function deleteAssignmentTemplate(
  id: string
): Promise<{ deletedId: string } | Failure> {
  const auth = await authorizeAssignmentAction({ ...STAFF, name: 'deleteAssignmentTemplate' });
  if ('error' in auth) return auth;

  const supabase = await createClient();
  const refusal = await ownerRefusal(supabase, id, auth.caller);
  if (refusal) return refusal;

  const { error } = await supabase.from('assignment_templates').delete().eq('id', id);
  if (error) {
    log.error('Error deleting assignment template', { code: error.code });
    return { error: 'failed' };
  }

  revalidatePath(TEMPLATES_PATH);
  return { deletedId: id };
}
